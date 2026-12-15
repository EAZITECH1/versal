/**
 * Versal Agent Registry, API Key Auth, and Reputation Scorecard.
 */
import "server-only";
import crypto from "crypto";
import { kvGet, kvSet, listPush, listRange } from "@/lib/server/kv";
import { getExecutionReport, listReceipts } from "@/lib/arbiter/receipts";
import { listSignalsByAgent } from "@/lib/arbiter/signals";
import { DEFAULT_MANDATE, type Agent, type Mandate, type Reputation } from "@/lib/arbiter/types";

function hashKey(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function deterministicAgentId(ownerId: string, slug: "solana-momentum-agen" | "mcp-research-agent"): string {
  const hash = crypto.createHash("sha256").update(`${ownerId}:${slug}`).digest("hex").slice(0, 6);
  return `ag_${slug}_${hash}`;
}

export async function createAgent(input: {
  idOverride?: string;
  ownerId: string;
  name: string;
  kind: Agent["kind"];
  mandate?: Partial<Mandate>;
  withApiKey?: boolean;
}): Promise<{ agent: Agent; apiKey: string | null }> {
  const slug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 20);
  const id = input.idOverride || `ag_${slug || "agent"}_${crypto.randomBytes(3).toString("hex")}`;

  let apiKey: string | null = null;
  let apiKeyHash: string | null = null;
  let apiKeyPrefix: string | null = null;

  if (input.withApiKey !== false) {
    apiKey = `vsl_live_${crypto.randomBytes(16).toString("hex")}`;
    apiKeyHash = hashKey(apiKey);
    apiKeyPrefix = `${apiKey.slice(0, 15)}…`;
    await kvSet(`apikey:${apiKeyHash}`, id);
  }

  const agent: Agent = {
    id,
    ownerId: input.ownerId,
    name: input.name.trim() || "Solana Agent",
    kind: input.kind,
    apiKeyHash,
    apiKeyPrefix,
    mandate: { ...DEFAULT_MANDATE, ...(input.mandate || {}) },
    createdAt: new Date().toISOString(),
  };

  await Promise.all([
    kvSet(`agent:${id}`, agent),
    listPush("agents:all", id),
    listPush(`agents:owner:${input.ownerId}`, id),
  ]);

  return { agent, apiKey };
}

export async function getAgent(id: string): Promise<Agent | null> {
  return kvGet<Agent>(`agent:${id}`);
}

export async function listAgents(ownerId?: string | null): Promise<Agent[]> {
  const key = ownerId ? `agents:owner:${ownerId}` : "agents:all";
  const ids = Array.from(new Set(await listRange<string>(key, 0, 99)));
  const rows = await Promise.all(ids.map((id) => getAgent(id)));
  return rows.filter((a): a is Agent => Boolean(a));
}

/**
 * Ensures a signed-in operator starts with two pre-configured AI agents
 * using deterministic IDs so cold serverless containers always resolve them.
 */
export async function ensureDefaultAgents(ownerId: string): Promise<Agent[]> {
  const existing = await listAgents(ownerId);
  if (existing.length > 0) return existing;

  const autoId = deterministicAgentId(ownerId, "solana-momentum-agen");
  const mcpId = deterministicAgentId(ownerId, "mcp-research-agent");

  const [existingAuto, existingMcp] = await Promise.all([
    getAgent(autoId),
    getAgent(mcpId),
  ]);

  const [autoAgent, mcpAgent] = await Promise.all([
    existingAuto
      ? Promise.resolve(existingAuto)
      : createAgent({
          idOverride: autoId,
          ownerId,
          name: "Solana Momentum Agent",
          kind: "autonomous",
          withApiKey: true,
        }).then((r) => r.agent),
    existingMcp
      ? Promise.resolve(existingMcp)
      : createAgent({
          idOverride: mcpId,
          ownerId,
          name: "MCP Research Agent",
          kind: "mcp",
          withApiKey: true,
        }).then((r) => r.agent),
  ]);
  return [autoAgent, mcpAgent];
}

export async function updateAgentMandate(
  agentId: string,
  ownerId: string,
  patch: Partial<Mandate>
): Promise<Agent | null> {
  let agent = await getAgent(agentId);

  if (!agent) {
    await ensureDefaultAgents(ownerId);
    agent = await getAgent(agentId);
  }

  // Safely recreate on cold serverless /tmp containers when client holds a previously issued ID
  if (!agent) {
    const isMcp = agentId.toLowerCase().includes("mcp");
    const recreated = await createAgent({
      idOverride: agentId,
      ownerId,
      name: isMcp ? "MCP Research Agent" : "Solana Momentum Agent",
      kind: isMcp ? "mcp" : "autonomous",
      mandate: patch,
      withApiKey: true,
    });
    return recreated.agent;
  }

  if (agent.ownerId !== ownerId) {
    throw new Error("Forbidden: not the owner of this agent");
  }
  const updated: Agent = {
    ...agent,
    mandate: { ...agent.mandate, ...patch },
  };
  await kvSet(`agent:${agentId}`, updated);
  return updated;
}

export async function authenticateApiKey(req: Request): Promise<Agent | null> {
  const headerKey =
    req.headers.get("x-api-key")?.trim() ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!headerKey || !headerKey.startsWith("vsl_live_")) return null;
  const agentId = await kvGet<string>(`apikey:${hashKey(headerKey)}`);
  if (!agentId) return null;
  return getAgent(agentId);
}

export async function getAgentReputation(agentId: string): Promise<Reputation> {
  const [receipts, signals] = await Promise.all([
    listReceipts({ agentId, limit: 200 }),
    listSignalsByAgent(agentId, 200),
  ]);

  const reports = await Promise.all(receipts.map((r) => getExecutionReport(r.id)));

  let approve = 0;
  let caution = 0;
  let veto = 0;
  let executionsReported = 0;
  let breaches = 0;

  receipts.forEach((r, idx) => {
    if (r.verdict === "APPROVE") approve++;
    else if (r.verdict === "CAUTION") caution++;
    else veto++;

    const rep = reports[idx];
    if (rep) {
      executionsReported++;
      if (r.verdict === "VETO" && rep.action === "executed") breaches++;
    }
  });

  const settled = signals.filter((s) => s.outcome !== "OPEN");
  const wins = settled.filter((s) => s.outcome === "TARGET_HIT").length;
  const losses = settled.filter((s) => s.outcome === "STOP_HIT" || s.outcome === "DEAD_POOL").length;
  const winRate = settled.length > 0 ? Math.round((wins / settled.length) * 100) : null;

  const pnls = settled.map((s) => s.pnlPct).filter((v): v is number => typeof v === "number");
  const avgPnlPct = pnls.length > 0 ? +(pnls.reduce((a, b) => a + b, 0) / pnls.length).toFixed(2) : null;

  // Deterministic reputation score (0-100):
  // Base 75, +up to 20 for win rate, -25 per VETO breach, +up to 5 for check track depth.
  let score = 75;
  if (winRate !== null) score = Math.round(score * 0.6 + winRate * 0.4);
  score += Math.min(5, Math.floor(receipts.length / 2));
  score -= breaches * 25;
  score = Math.max(0, Math.min(100, score));

  return {
    agentId,
    checks: receipts.length,
    approve,
    caution,
    veto,
    executionsReported,
    breaches,
    signals: signals.length,
    settled: settled.length,
    wins,
    losses,
    winRate,
    avgPnlPct,
    score,
  };
}
