/**
 * Versal memory layer: Mem0 (managed) with a local fallback.
 *
 * Memories are written verbatim (infer: false) so the stored text matches the
 * receipt it cites. Every memory carries metadata: { mint, symbol, receiptHash,
 * severity, kind } so it can be traced back to evidence.
 *
 * Scopes:
 *  - agent  -> user_id = versal:agent:<agentId>   (this agent's own lessons)
 *  - global -> user_id = versal:global            (shared token-level red flags)
 */
import "server-only";
import MemoryClient from "mem0ai";
import { listPush, listRange } from "@/lib/server/kv";
import type { Mem0Verification, MemoryCitation } from "@/lib/arbiter/types";

export type MemoryKind = "verdict" | "execution" | "outcome" | "rug" | "breach" | "note";
export type Severity = "info" | "positive" | "loss" | "rug" | "breach";

export interface MemoryWrite {
  text: string;
  scope: "agent" | "global";
  agentId?: string;
  kind: MemoryKind;
  severity: Severity;
  mint?: string;
  symbol?: string;
  receiptHash?: string;
}

export interface StoredMemory extends MemoryCitation {
  kind?: string;
  mint?: string | null;
  symbol?: string | null;
  createdAt?: string | null;
}

let client: MemoryClient | null = null;
export function isMem0Configured(): boolean {
  return Boolean(process.env.MEM0_API_KEY?.trim());
}
function mem0(): MemoryClient | null {
  if (!isMem0Configured()) return null;
  if (!client) client = new MemoryClient({ apiKey: process.env.MEM0_API_KEY!.trim() });
  return client;
}

const scopeId = (scope: "agent" | "global", agentId?: string) =>
  scope === "global" ? "versal:global" : `versal:agent:${agentId || "unknown"}`;

const localKey = (scope: "agent" | "global", agentId?: string) => `mem:${scopeId(scope, agentId)}`;

export async function remember(m: MemoryWrite): Promise<{ id: string | null; backend: "mem0" | "local"; error?: string }> {
  const metadata = {
    kind: m.kind,
    severity: m.severity,
    mint: m.mint || null,
    symbol: m.symbol || null,
    receipt_hash: m.receiptHash || null,
    app: "versal",
  };
  const c = mem0();
  const localId = `lm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  if (!c) {
    await listPush<StoredMemory>(localKey(m.scope, m.agentId), {
      id: localId,
      text: m.text,
      scope: m.scope,
      receiptHash: m.receiptHash || null,
      severity: m.severity,
      backend: "local",
      kind: m.kind,
      mint: m.mint || null,
      symbol: m.symbol || null,
      createdAt: new Date().toISOString(),
    });
    return { id: localId, backend: "local" };
  }

  try {
    const res: any = await c.add([{ role: "user", content: m.text }], {
      userId: scopeId(m.scope, m.agentId),
      metadata,
      infer: false,
    });
    const first = Array.isArray(res) ? res[0] : res?.results?.[0] ?? res;
    const realId = first?.id || first?.event_id || first?.eventId || localId;
    await listPush<StoredMemory>(localKey(m.scope, m.agentId), {
      id: realId,
      text: m.text,
      scope: m.scope,
      receiptHash: m.receiptHash || null,
      severity: m.severity,
      backend: "mem0",
      kind: m.kind,
      mint: m.mint || null,
      symbol: m.symbol || null,
      createdAt: new Date().toISOString(),
    });
    return { id: realId, backend: "mem0" };
  } catch (err) {
    await listPush<StoredMemory>(localKey(m.scope, m.agentId), {
      id: localId,
      text: m.text,
      scope: m.scope,
      receiptHash: m.receiptHash || null,
      severity: m.severity,
      backend: "local",
      kind: m.kind,
      mint: m.mint || null,
      symbol: m.symbol || null,
      createdAt: new Date().toISOString(),
    });
    return { id: localId, backend: "local", error: err instanceof Error ? err.message : String(err) };
  }
}

function toCitation(r: any, scope: "agent" | "global"): StoredMemory {
  const md = r?.metadata || {};
  return {
    id: r?.id || "",
    text: r?.memory || r?.data?.memory || "",
    scope,
    receiptHash: md.receipt_hash ?? md.receiptHash ?? null,
    severity: md.severity ?? null,
    backend: "mem0",
    kind: md.kind ?? null,
    mint: md.mint ?? null,
    symbol: md.symbol ?? null,
    createdAt: r?.created_at || r?.createdAt || null,
  };
}

function localSearch(list: StoredMemory[], query: string, mint?: string, topK = 5): StoredMemory[] {
  const scoped = mint ? list.filter((m) => m.mint === mint) : list;
  const words = query.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  return scoped
    .map((m) => {
      const hay = `${m.text} ${m.symbol || ""}`.toLowerCase();
      let score = words.reduce((s, w) => s + (hay.includes(w) ? 1 : 0), 0);
      if (mint && m.mint === mint) score += 5;
      return { m, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((x) => x.m);
}

/** Recall memories for one scope using Mem0 metadata filters (mint-isolated when mint is provided). */
export async function recall(
  query: string,
  opts: { scope: "agent" | "global"; agentId?: string; mint?: string; topK?: number }
): Promise<StoredMemory[]> {
  const topK = opts.topK ?? 5;
  const c = mem0();
  const uid = scopeId(opts.scope, opts.agentId);
  const filters: Record<string, any> = opts.mint
    ? { AND: [{ user_id: uid }, { metadata: { mint: opts.mint } }] }
    : { user_id: uid };

  if (c) {
    try {
      const res = await c.search(query, { filters, topK });
      const out = (res?.results || []).map((r) => toCitation(r, opts.scope)).filter((m) => m.text);
      if (out.length > 0) return out;
      if (opts.mint) return [];
    } catch {
      // fall through to local mirror
    }
  }
  const list = await listRange<StoredMemory>(localKey(opts.scope, opts.agentId), 0, 499);
  return localSearch(list, query, opts.mint, topK).map((m) => ({ ...m, backend: m.backend || "local" }));
}

/** List recent memories (Memory Vault UI). Prefers live Mem0 Cloud getAll; falls back to local mirror. */
export async function listMemories(scope: "agent" | "global", agentId?: string, limit = 100): Promise<StoredMemory[]> {
  const c = mem0();
  if (c) {
    try {
      const res = await c.getAll({
        filters: { user_id: scopeId(scope, agentId) },
        pageSize: limit,
      });
      if (Array.isArray(res?.results)) {
        return res.results.map((r) => toCitation(r, scope)).filter((m) => m.text);
      }
    } catch {
      // fall back to local mirror if Mem0 Cloud request fails
    }
  }
  return listRange<StoredMemory>(localKey(scope, agentId), 0, limit - 1);
}

/**
 * Verifies that a receipt's decision record exists in Mem0 (or local mirror)
 * and carries the matching `receipt_hash`.
 */
export async function verifyMemoryByReceipt(params: {
  receiptId: string;
  receiptHash: string;
  scope: "agent" | "global";
  agentId?: string;
  memoryId?: string | null;
}): Promise<Mem0Verification> {
  const c = mem0();
  if (c) {
    try {
      if (params.memoryId && !params.memoryId.startsWith("lm_")) {
        const record: any = await c.get(params.memoryId).catch(() => null);
        const recHash = record?.metadata?.receipt_hash ?? record?.metadata?.receiptHash ?? null;
        const recText = String(record?.memory || record?.data?.memory || "");
        if (record && (recHash === params.receiptHash || recText.includes(params.receiptId))) {
          return {
            recorded: true,
            matched: true,
            memoryId: record.id || params.memoryId,
            backend: "mem0",
            detail: `Mem0 Cloud record ${record.id || params.memoryId} verified with matching receipt_hash.`,
          };
        }
      }

      const searchRes = await c.search(params.receiptId, {
        filters: {
          AND: [
            { user_id: scopeId(params.scope, params.agentId) },
            { metadata: { receipt_hash: params.receiptHash } },
          ],
        },
        topK: 5,
      });
      const hit = (searchRes?.results || []).find((r: any) => {
        const h = r?.metadata?.receipt_hash ?? r?.metadata?.receiptHash ?? null;
        const txt = String(r?.memory || r?.data?.memory || "");
        return h === params.receiptHash || txt.includes(params.receiptId);
      });
      if (hit) {
        return {
          recorded: true,
          matched: true,
          memoryId: hit.id || params.memoryId || null,
          backend: "mem0",
          detail: `Mem0 Cloud search matched receipt_hash ${params.receiptHash.slice(0, 12)}….`,
        };
      }
    } catch {
      // fall through to local mirror check
    }
  }

  const localList = await listMemories(params.scope, params.agentId, 200);
  const localHit = localList.find((m) => m.receiptHash === params.receiptHash);
  if (localHit) {
    return {
      recorded: true,
      matched: true,
      memoryId: params.memoryId || localHit.id,
      backend: localHit.backend || "local",
      detail: c
        ? `Matched in local mirror (${localHit.id}); Mem0 Cloud lookup did not return record yet.`
        : `Decision record ${localHit.id} matched in local mirror (add MEM0_API_KEY for Mem0 Cloud).`,
    };
  }

  return {
    recorded: Boolean(params.memoryId),
    matched: false,
    memoryId: params.memoryId || null,
    backend: c ? "mem0" : "local",
    detail: "No Mem0 record matched this receipt hash.",
  };
}
