/**
 * Pure canonical payload builder for Versal receipts.
 * Shared by both server (Node crypto) and browser (/verify/[id] WebCrypto)
 * so hash verification is 100% identical on both sides.
 */
import { canonicalJson } from "@/lib/utils";
import type { Receipt } from "@/lib/arbiter/types";

export type ReceiptHashable = Pick<
  Receipt,
  | "version"
  | "seq"
  | "prevHash"
  | "createdAt"
  | "agentId"
  | "solana"
  | "intent"
  | "token"
  | "snapshot"
  | "mandate"
  | "rules"
  | "memories"
  | "verdict"
  | "reasons"
  | "explanation"
>;

export function receiptPayloadForHash(r: ReceiptHashable): string {
  return canonicalJson({
    version: r.version,
    seq: r.seq,
    prevHash: r.prevHash,
    createdAt: r.createdAt,
    agentId: r.agentId,
    solana: r.solana,
    intent: r.intent,
    token: r.token,
    snapshot: r.snapshot,
    mandate: r.mandate,
    rules: r.rules,
    memories: r.memories,
    verdict: r.verdict,
    reasons: r.reasons,
    explanation: r.explanation,
  });
}
