/**
 * Tamper-evident receipt chain, execution reports, Solana Memo anchor storage,
 * and Dispute Replay builder.
 */
import "server-only";
import crypto from "crypto";
import { kvGet, kvSet, listPush, listRange } from "@/lib/server/kv";
import { receiptPayloadForHash, type ReceiptHashable } from "@/lib/arbiter/hash";
import { remember, verifyMemoryByReceipt } from "@/lib/server/memory";
import { getCoinNewsAndInsights, getWalletTradesCG } from "@/lib/server/coingecko";
import type {
  DisputeReplayResult,
  ExecutionReport,
  Mem0DecisionLink,
  OnChainTradeAudit,
  Receipt,
  ReplayClassification,
  Signal,
} from "@/lib/arbiter/types";

export const GENESIS_HASH = "0".repeat(64);

export function computeReceiptHash(payload: ReceiptHashable): string {
  const canonical = receiptPayloadForHash(payload);
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

interface ChainHead {
  seq: number;
  hash: string;
}

export type ReceiptDraft = Omit<Receipt, "id" | "seq" | "prevHash" | "hash" | "version" | "anchor">;

export async function appendReceipt(draft: ReceiptDraft): Promise<Receipt> {
  const head = (await kvGet<ChainHead>("chain:head")) || { seq: 0, hash: GENESIS_HASH };
  const seq = head.seq + 1;
  const prevHash = head.hash;

  const hashable: ReceiptHashable = {
    version: 1,
    seq,
    prevHash,
    createdAt: draft.createdAt,
    agentId: draft.agentId,
    solana: draft.solana,
    intent: draft.intent,
    token: draft.token,
    snapshot: draft.snapshot,
    mandate: draft.mandate,
    rules: draft.rules,
    memories: draft.memories,
    verdict: draft.verdict,
    reasons: draft.reasons,
    explanation: draft.explanation,
  };

  const hash = computeReceiptHash(hashable);
  const id = `vsl_r_${seq}_${hash.slice(0, 8)}`;

  const receipt: Receipt = {
    ...hashable,
    id,
    ownerId: draft.ownerId,
    apiTraces: draft.apiTraces,
    newsContext: draft.newsContext,
    hash,
    anchor: null,
  };

  await Promise.all([
    kvSet(`receipt:${id}`, receipt),
    kvSet(`receipt_seq:${seq}`, id),
    kvSet("chain:head", { seq, hash }),
    listPush("receipts:all", id),
    listPush(`receipts:agent:${draft.agentId}`, id),
    draft.ownerId ? listPush(`receipts:owner:${draft.ownerId}`, id) : Promise.resolve(),
  ]);

  return receipt;
}

export async function getReceipt(id: string): Promise<Receipt | null> {
  return kvGet<Receipt>(`receipt:${id}`);
}

export async function listReceipts(opts: {
  ownerId?: string | null;
  agentId?: string | null;
  limit?: number;
} = {}): Promise<Receipt[]> {
  const limit = opts.limit ?? 40;
  const key = opts.agentId
    ? `receipts:agent:${opts.agentId}`
    : opts.ownerId
    ? `receipts:owner:${opts.ownerId}`
    : "receipts:all";
  const ids = await listRange<string>(key, 0, limit - 1);
  const unique = Array.from(new Set(ids));
  const items = await Promise.all(unique.map((id) => getReceipt(id)));
  return items.filter((r): r is Receipt => Boolean(r));
}

export async function verifyReceiptIntegrity(receipt: Receipt): Promise<{
  hashValid: boolean;
  computedHash: string;
  storedHash: string;
  chainValid: boolean;
}> {
  const computedHash = computeReceiptHash(receipt);
  const hashValid = computedHash === receipt.hash;

  let chainValid = false;
  if (receipt.seq === 1) {
    chainValid = receipt.prevHash === GENESIS_HASH;
  } else {
    const prevId = await kvGet<string>(`receipt_seq:${receipt.seq - 1}`);
    const prev = prevId ? await getReceipt(prevId) : null;
    chainValid = Boolean(prev && prev.hash === receipt.prevHash && computeReceiptHash(prev) === prev.hash);
  }

  return {
    hashValid,
    computedHash,
    storedHash: receipt.hash,
    chainValid,
  };
}

export async function getExecutionReport(receiptId: string): Promise<ExecutionReport | null> {
  return kvGet<ExecutionReport>(`exec:${receiptId}`);
}

export async function saveExecutionReport(
  receiptId: string,
  input: { action: "executed" | "skipped"; txSignature?: string }
): Promise<{ report: ExecutionReport; breachRecorded: boolean }> {
  const receipt = await getReceipt(receiptId);
  if (!receipt) {
    throw new Error(`Receipt ${receiptId} not found`);
  }

  const sym = receipt.token?.symbol || receipt.intent.token;
  const tx = input.txSignature?.trim() || undefined;
  const isBreach = input.action === "executed" && receipt.verdict === "VETO";

  // Record EVERY execution AND skip in Mem0 Cloud linked to the SHA-256 receipt_hash.
  // Compliant executions and skips use severity "info" so they build a complete
  // verifiable audit trail without falsely triggering Rule R10 risk downgrades.
  const memText = isBreach
    ? `POLICY BREACH: Agent ${receipt.agentId} executed ${receipt.intent.side.toUpperCase()} $${receipt.intent.sizeUsd} on ${sym} despite Versal VETO (${receipt.reasons.join("; ")}). Receipt ${receipt.id} | hash ${receipt.hash.slice(0, 12)}.`
    : input.action === "executed"
    ? `TRADE EXECUTED: Agent ${receipt.agentId} executed ${receipt.intent.side.toUpperCase()} $${receipt.intent.sizeUsd} on ${sym} after Versal ${receipt.verdict}${tx ? ` (tx ${tx.slice(0, 12)}…)` : ""}. Receipt ${receipt.id} | hash ${receipt.hash.slice(0, 12)}.`
    : `TRADE SKIPPED: Agent ${receipt.agentId} skipped ${receipt.intent.side.toUpperCase()} $${receipt.intent.sizeUsd} on ${sym} after Versal ${receipt.verdict} (${receipt.reasons[0] || "policy followed"}). Receipt ${receipt.id} | hash ${receipt.hash.slice(0, 12)}.`;

  const memRes = await remember({
    scope: "agent",
    agentId: receipt.agentId,
    kind: isBreach ? "breach" : "execution",
    severity: isBreach ? "breach" : "info",
    mint: receipt.token?.mint,
    symbol: sym,
    receiptHash: receipt.hash,
    text: memText,
  });

  const report: ExecutionReport = {
    receiptId,
    action: input.action,
    txSignature: tx,
    reportedAt: new Date().toISOString(),
    mem0MemoryId: memRes.id,
    mem0Backend: memRes.backend,
  };

  await kvSet(`exec:${receiptId}`, report);

  return { report, breachRecorded: isBreach };
}

export async function saveAnchor(receiptId: string, txSignature: string): Promise<Receipt | null> {
  const receipt = await getReceipt(receiptId);
  if (!receipt) return null;
  const updated: Receipt = {
    ...receipt,
    anchor: { txSignature: txSignature.trim(), anchoredAt: new Date().toISOString() },
  };
  await kvSet(`receipt:${receiptId}`, updated);
  return updated;
}

export async function saveMem0Decision(
  receiptId: string,
  mem0Decision: Mem0DecisionLink
): Promise<Receipt | null> {
  const receipt = await getReceipt(receiptId);
  if (!receipt) return null;
  const updated: Receipt = {
    ...receipt,
    mem0Decision,
  };
  await kvSet(`receipt:${receiptId}`, updated);
  return updated;
}

export async function buildDisputeReplay(receiptId: string): Promise<DisputeReplayResult | null> {
  const receipt = await getReceipt(receiptId);
  if (!receipt) return null;

  const [integrity, executionReportRes, linkedSignalId, newsRes, mem0Verification, walletTradesRes] =
    await Promise.all([
      verifyReceiptIntegrity(receipt),
      getExecutionReport(receiptId),
      kvGet<string>(`signal_by_receipt:${receiptId}`),
      receipt.newsContext && receipt.newsContext.length > 0
        ? Promise.resolve({ items: receipt.newsContext })
        : getCoinNewsAndInsights(receipt.token?.coingeckoCoinId || null),
      verifyMemoryByReceipt({
        receiptId: receipt.id,
        receiptHash: receipt.hash,
        scope: receipt.mem0Decision?.scope || "agent",
        agentId: receipt.agentId,
        memoryId: receipt.mem0Decision?.id,
      }),
      receipt.intent.wallet && receipt.token?.mint
        ? getWalletTradesCG(receipt.intent.wallet, receipt.token.mint).catch(() => null)
        : Promise.resolve(null),
    ]);

  let executionReport = executionReportRes;
  const signal = linkedSignalId ? await kvGet<Signal>(`signal:${linkedSignalId}`) : null;

  // Trustless on-chain VETO breach audit via CoinGecko wallets/{address}/trades
  let onChainAudit: OnChainTradeAudit | null = null;
  if (receipt.intent.wallet && receipt.token?.mint && walletTradesRes) {
    const receiptMs = Date.parse(receipt.createdAt);
    const afterReceipt = walletTradesRes.value.filter((t) => {
      const ts = Date.parse(t.blockTimestamp);
      return Number.isFinite(ts) && ts >= receiptMs - 60_000;
    });
    const tradedAfterReceipt = afterReceipt.length > 0;
    const latestTxHash = afterReceipt[0]?.txHash || null;
    const totalVolumeUsd = Math.round(afterReceipt.reduce((s, t) => s + t.volumeUsd, 0));
    const breachDetectedOnChain = receipt.verdict === "VETO" && tradedAfterReceipt;

    onChainAudit = {
      checked: true,
      wallet: receipt.intent.wallet,
      matchedTradesCount: afterReceipt.length,
      tradedAfterReceipt,
      breachDetectedOnChain,
      latestTxHash,
      totalVolumeUsd,
      detail: breachDetectedOnChain
        ? `Independent CoinGecko on-chain audit caught ${afterReceipt.length} swap(s) ($${totalVolumeUsd.toLocaleString()}) on ${receipt.token.symbol} after VETO (tx ${latestTxHash?.slice(0, 10) || "on-chain"}…).`
        : tradedAfterReceipt
        ? `Verified ${afterReceipt.length} on-chain swap(s) ($${totalVolumeUsd.toLocaleString()}) for ${receipt.token.symbol} after issuance.`
        : `Zero on-chain swaps on ${receipt.token.symbol} detected for vault since receipt issuance.`,
      source: walletTradesRes.source,
    };

    if (breachDetectedOnChain && !executionReport) {
      const saved = await saveExecutionReport(receipt.id, {
        action: "executed",
        txSignature: latestTxHash || undefined,
      }).catch(() => null);
      if (saved) executionReport = saved.report;
    }
  }

  let classification: ReplayClassification = "APPROVED_IN_PROGRESS";
  let summary = "Trade passed Versal policy checks and has no settled loss or policy breach recorded.";

  if (!integrity.hashValid) {
    classification = "DATA_TAMPERED";
    summary = "Stored receipt payload no longer matches its SHA-256 digest. Possible tampering detected.";
  } else if (receipt.verdict === "VETO" && (onChainAudit?.breachDetectedOnChain || executionReport?.action === "executed")) {
    classification = "POLICY_BREACH_IGNORED_VETO";
    summary = onChainAudit?.breachDetectedOnChain
      ? `Independent CoinGecko wallet trade audit proved the agent vault executed ${receipt.token?.symbol || receipt.intent.token} despite a deterministic VETO (${receipt.reasons[0] || "mandate violation"}).`
      : `Agent ignored a deterministic Versal VETO (${receipt.reasons[0] || "mandate violation"}) and executed anyway.`;
  } else if (receipt.verdict === "VETO") {
    classification = "PREVENTED_LOSS_VETO";
    summary = `Versal blocked this trade before execution due to: ${receipt.reasons.join("; ") || "mandate risk"}.`;
  } else if (signal?.outcome === "STOP_HIT" || signal?.outcome === "DEAD_POOL") {
    classification = "POLICY_FOLLOWED_MARKET_MOVE";
    summary = `Mandate rules passed at entry and CoinGecko data matched the receipt hash, but the market moved against the thesis (${signal.outcome.replace("_", " ")} at ${signal.pnlPct ?? 0}%).`;
  } else if (signal?.outcome === "TARGET_HIT") {
    classification = "POLICY_FOLLOWED_WIN";
    summary = `Mandate rules passed at entry and the verified signal hit its target (${signal.pnlPct ?? 0}%).`;
  }

  const timeline: DisputeReplayResult["timeline"] = [
    {
      step: "1. CoinGecko Market Snapshot",
      status: receipt.snapshot ? "ok" : "fail",
      detail: receipt.snapshot
        ? `${receipt.token?.symbol || receipt.intent.token} priced at $${receipt.snapshot.priceUsd ?? "?"} with $${Math.round(receipt.snapshot.pool?.reserveUsd || 0).toLocaleString()} pool reserve.`
        : "Token could not be resolved on Solana.",
      timestamp: receipt.createdAt,
    },
    {
      step: "2. Mem0 Memory Recall",
      status: receipt.memories.some((m) => m.severity === "rug" || m.severity === "breach" || m.severity === "loss")
        ? "warn"
        : "ok",
      detail:
        receipt.memories.length > 0
          ? `Recalled ${receipt.memories.length} memory record(s) across agent & global scopes.`
          : "No prior risk memories matched this token or pattern.",
      timestamp: receipt.createdAt,
    },
    {
      step: "3. Deterministic Policy Gate (R1–R13)",
      status: receipt.verdict === "VETO" ? "fail" : receipt.verdict === "CAUTION" ? "warn" : "ok",
      detail: `${receipt.rules.filter((r) => r.status === "pass").length} pass · ${receipt.rules.filter((r) => r.status === "warn").length} warn · ${receipt.rules.filter((r) => r.status === "fail").length} fail → Verdict: ${receipt.verdict}`,
      timestamp: receipt.createdAt,
    },
    {
      step: "4. SHA-256 Receipt & Solana Slot",
      status: integrity.hashValid ? "ok" : "fail",
      detail: integrity.hashValid
        ? `Hash verified (${receipt.hash.slice(0, 12)}…) at Solana slot #${receipt.solana.slot ?? "unavailable"}.`
        : `Hash mismatch: stored ${receipt.hash.slice(0, 12)}… != computed ${integrity.computedHash.slice(0, 12)}…`,
      timestamp: receipt.createdAt,
    },
  ];

  timeline.push({
    step: "5. Mem0 Decision Cross-Check",
    status: mem0Verification.matched ? "ok" : "warn",
    detail: mem0Verification.detail,
    timestamp: receipt.mem0Decision?.writtenAt || receipt.createdAt,
  });

  if (executionReport) {
    timeline.push({
      step: "6. Agent Execution Report (Logged to Mem0)",
      status: receipt.verdict === "VETO" && executionReport.action === "executed" ? "fail" : "ok",
      detail:
        receipt.verdict === "VETO" && executionReport.action === "executed"
          ? `Agent reported EXECUTED despite VETO (Policy Breach logged to Mem0).`
          : `Agent reported ${executionReport.action.toUpperCase()}${executionReport.txSignature ? ` (tx ${executionReport.txSignature.slice(0, 10)}…)` : ""} — recorded in Mem0${executionReport.mem0MemoryId ? ` (${executionReport.mem0MemoryId})` : ""}.`,
      timestamp: executionReport.reportedAt,
    });
  }

  if (signal) {
    timeline.push({
      step: executionReport ? "7. 24h CoinGecko OHLCV Settlement" : "6. 24h CoinGecko OHLCV Settlement",
      status:
        signal.outcome === "TARGET_HIT"
          ? "ok"
          : signal.outcome === "OPEN"
          ? "warn"
          : "fail",
      detail:
        signal.outcome === "OPEN"
          ? `Signal open — entry $${signal.entry}, target $${signal.target}, stop $${signal.stop}.`
          : `${signal.outcome.replace("_", " ")} (${signal.pnlPct ?? 0}%): ${signal.settlementNote || ""}`,
      timestamp: signal.settledAt || signal.createdAt,
    });
  }

  if (onChainAudit?.checked) {
    timeline.push({
      step: `${timeline.length + 1}. On-Chain Vault Trade Audit (CoinGecko)`,
      status: onChainAudit.breachDetectedOnChain ? "fail" : "ok",
      detail: onChainAudit.detail,
      timestamp: onChainAudit.source?.fetchedAt || new Date().toISOString(),
    });
  }

  return {
    receiptId: receipt.id,
    hashValid: integrity.hashValid,
    computedHash: integrity.computedHash,
    storedHash: integrity.storedHash,
    chainValid: integrity.chainValid,
    classification,
    summary,
    timeline,
    newsContext: newsRes.items,
    signal,
    executionReport,
    onChainAudit,
    mem0Verification,
  };
}
