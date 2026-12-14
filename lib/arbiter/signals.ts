/**
 * Arbiter-Gated Verified Signals & 24h CoinGecko OHLCV Settlement.
 */
import "server-only";
import crypto from "crypto";
import { kvGet, kvSet, listPush, listRange } from "@/lib/server/kv";
import { getPool, getPoolOhlcv, type OhlcvBar } from "@/lib/server/coingecko";
import { remember } from "@/lib/server/memory";
import { chat } from "@/lib/server/llm";
import { getReceipt } from "@/lib/arbiter/receipts";
import { runArbiterCheck } from "@/lib/arbiter/engine";
import { formatUsd } from "@/lib/utils";
import type { Receipt, Signal, SignalOutcome } from "@/lib/arbiter/types";

export class SignalVetoError extends Error {
  constructor(message: string, public receipt: Receipt) {
    super(message);
  }
}

function roundPrice(p: number): number {
  if (p <= 0) return 0;
  if (p >= 10) return +p.toFixed(2);
  if (p >= 0.01) return +p.toFixed(4);
  return +p.toPrecision(5);
}

export async function createVerifiedSignal(input: {
  receiptId?: string;
  token?: string;
  sizeUsd?: number;
  targetPct?: number;
  stopPct?: number;
  thesis: string;
  agentId: string;
  ownerId: string | null;
}): Promise<{ signal: Signal; receipt: Receipt }> {
  let receipt: Receipt | null = null;
  if (input.receiptId) {
    receipt = await getReceipt(input.receiptId);
  }
  if (!receipt) {
    if (!input.token) {
      throw new Error("Either receiptId or token is required");
    }
    receipt = await runArbiterCheck({
      intent: {
        token: input.token,
        side: "buy",
        sizeUsd: input.sizeUsd ?? 1000,
        rationale: input.thesis,
      },
      agentId: input.agentId,
      ownerId: input.ownerId,
    });
  }

  if (receipt.verdict === "VETO") {
    throw new SignalVetoError(
      `Signal rejected by Versal Arbiter (${receipt.reasons[0] || "Mandate VETO"})`,
      receipt
    );
  }

  if (!receipt.token || !receipt.snapshot?.priceUsd || !receipt.snapshot?.pool) {
    throw new Error("Cannot anchor signal without verified CoinGecko price and pool");
  }

  const entry = receipt.snapshot.priceUsd;
  const targetPct = Math.max(1, Math.min(200, Number(input.targetPct) || 8));
  const stopPct = Math.max(1, Math.min(80, Number(input.stopPct) || 5));

  const target = roundPrice(entry * (1 + targetPct / 100));
  const stop = roundPrice(entry * (1 - stopPct / 100));
  const now = new Date();
  const settleAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

  const signal: Signal = {
    id: `sig_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`,
    receiptId: receipt.id,
    agentId: receipt.agentId,
    ownerId: input.ownerId ?? receipt.ownerId,
    mint: receipt.token.mint,
    symbol: receipt.token.symbol,
    pool: receipt.snapshot.pool.address,
    direction: "LONG",
    entry,
    target,
    stop,
    createdAt: now.toISOString(),
    settleAt,
    thesis: input.thesis.trim() || `Arbiter-${receipt.verdict} LONG call on ${receipt.token.symbol}`,
    outcome: "OPEN",
  };

  await Promise.all([
    kvSet(`signal:${signal.id}`, signal),
    kvSet(`signal_by_receipt:${receipt.id}`, signal.id),
    listPush("signals:all", signal.id),
    listPush(`signals:agent:${signal.agentId}`, signal.id),
    signal.ownerId ? listPush(`signals:owner:${signal.ownerId}`, signal.id) : Promise.resolve(),
  ]);

  return { signal, receipt };
}

export async function getSignal(id: string): Promise<Signal | null> {
  return kvGet<Signal>(`signal:${id}`);
}

export async function listSignals(opts: { ownerId?: string | null; limit?: number } = {}): Promise<Signal[]> {
  const key = opts.ownerId ? `signals:owner:${opts.ownerId}` : "signals:all";
  const ids = Array.from(new Set(await listRange<string>(key, 0, (opts.limit ?? 50) - 1)));
  const items = await Promise.all(ids.map((id) => getSignal(id)));
  return items.filter((s): s is Signal => Boolean(s));
}

export async function listSignalsByAgent(agentId: string, limit = 100): Promise<Signal[]> {
  const ids = Array.from(new Set(await listRange<string>(`signals:agent:${agentId}`, 0, limit - 1)));
  const items = await Promise.all(ids.map((id) => getSignal(id)));
  return items.filter((s): s is Signal => Boolean(s));
}

function evaluateOhlcvWindow(
  bars: OhlcvBar[],
  signal: Signal
): { outcome: SignalOutcome; exitPrice: number; note: string } | null {
  const startSec = Math.floor(new Date(signal.createdAt).getTime() / 1000);
  const relevant = bars.filter((b) => b.t >= startSec - 3600);
  if (relevant.length === 0) return null;

  for (const bar of relevant) {
    if (bar.l <= signal.stop) {
      return {
        outcome: "STOP_HIT",
        exitPrice: signal.stop,
        note: `Candle low (${formatUsd(bar.l)}) breached stop (${formatUsd(signal.stop)}) at ${new Date(bar.t * 1000).toISOString()}.`,
      };
    }
    if (bar.h >= signal.target) {
      return {
        outcome: "TARGET_HIT",
        exitPrice: signal.target,
        note: `Candle high (${formatUsd(bar.h)}) reached target (${formatUsd(signal.target)}) at ${new Date(bar.t * 1000).toISOString()}.`,
      };
    }
  }
  return null;
}

export async function settleSignal(
  signalId: string,
  opts: { force?: boolean } = {}
): Promise<{ settled: boolean; signal: Signal; reason?: string }> {
  const signal = await getSignal(signalId);
  if (!signal) {
    throw new Error(`Signal ${signalId} not found`);
  }
  if (signal.outcome !== "OPEN") {
    return { settled: true, signal };
  }

  const now = Date.now();
  const due = now >= new Date(signal.settleAt).getTime();
  if (!due && !opts.force) {
    return {
      settled: false,
      signal,
      reason: "24h settlement window not elapsed yet (pass force: true to check live candles now).",
    };
  }

  const [poolRes, hourBars, minuteBars] = await Promise.all([
    getPool(signal.pool).catch(() => null),
    getPoolOhlcv(signal.pool, "hour", { limit: 36 }).catch(() => null),
    getPoolOhlcv(signal.pool, "minute", { aggregate: 5, limit: 48 }).catch(() => null),
  ]);

  const currentPrice = poolRes?.value.baseTokenPriceUsd ?? minuteBars?.value.at(-1)?.c ?? signal.entry;
  const reserveUsd = poolRes?.value.reserveUsd ?? null;
  const source = poolRes?.source || minuteBars?.source || hourBars?.source;

  let outcome: SignalOutcome = "OPEN";
  let exitPrice = currentPrice;
  let note = `Checked live pool price ${formatUsd(currentPrice)} vs target ${formatUsd(signal.target)} and stop ${formatUsd(signal.stop)}.`;

  if (reserveUsd !== null && reserveUsd < 500) {
    outcome = "DEAD_POOL";
    exitPrice = currentPrice;
    note = `Pool liquidity drained to ${formatUsd(reserveUsd)} (< $500). Marked DEAD_POOL.`;
  } else {
    // Check minute candles first for recent signals, then hourly candles
    const minHit = minuteBars ? evaluateOhlcvWindow(minuteBars.value, signal) : null;
    const hrHit = !minHit && hourBars ? evaluateOhlcvWindow(hourBars.value, signal) : null;
    const hit = minHit || hrHit;
    if (hit) {
      outcome = hit.outcome;
      exitPrice = hit.exitPrice;
      note = hit.note;
    } else if (currentPrice >= signal.target) {
      outcome = "TARGET_HIT";
      exitPrice = currentPrice;
      note = `Live CoinGecko spot price (${formatUsd(currentPrice)}) reached target (${formatUsd(signal.target)}).`;
    } else if (currentPrice <= signal.stop) {
      outcome = "STOP_HIT";
      exitPrice = currentPrice;
      note = `Live CoinGecko spot price (${formatUsd(currentPrice)}) breached stop (${formatUsd(signal.stop)}).`;
    } else if (due || opts.force) {
      outcome = "EXPIRED";
      exitPrice = currentPrice;
      note = `Window closed at ${formatUsd(currentPrice)} without hitting target (${formatUsd(signal.target)}) or stop (${formatUsd(signal.stop)}).`;
    }
  }

  const pnlPct = signal.entry > 0 ? +(((exitPrice - signal.entry) / signal.entry) * 100).toFixed(2) : 0;

  const fallbackPostMortem = `${signal.symbol} LONG settled ${outcome.replace("_", " ")} at ${formatUsd(exitPrice)} (${pnlPct >= 0 ? "+" : ""}${pnlPct}% vs entry ${formatUsd(signal.entry)}). ${note}`;
  const llmPostMortem = await chat(
    "Write a concise 2-sentence post-mortem for a verified Solana trade signal. Cite only the verified entry, exit, PnL, and reason. End with one concrete lesson for Mem0 memory.",
    `Token: ${signal.symbol} (${signal.mint})\nEntry: ${formatUsd(signal.entry)}\nTarget: ${formatUsd(signal.target)}\nStop: ${formatUsd(signal.stop)}\nOutcome: ${outcome} (${pnlPct}%)\nDetail: ${note}\nThesis: ${signal.thesis}`,
    { maxTokens: 140, temperature: 0.2, timeoutMs: 6000 }
  );
  const postMortem = llmPostMortem || fallbackPostMortem;

  const receipt = await getReceipt(signal.receiptId);
  const severity =
    outcome === "DEAD_POOL" ? "rug" : outcome === "STOP_HIT" || pnlPct < -2 ? "loss" : "positive";

  const memRes = await remember({
    scope: outcome === "DEAD_POOL" ? "global" : "agent",
    agentId: signal.agentId,
    kind: "outcome",
    severity,
    mint: signal.mint,
    symbol: signal.symbol,
    receiptHash: receipt?.hash,
    text: `24h Settlement (${signal.symbol}): ${outcome} (${pnlPct >= 0 ? "+" : ""}${pnlPct}%). ${postMortem}`,
  });

  const updated: Signal = {
    ...signal,
    outcome,
    settledAt: new Date().toISOString(),
    exitPrice,
    pnlPct,
    settlementNote: note,
    settlementSource: source,
    postMortem,
    memoryId: memRes.id,
  };

  await kvSet(`signal:${signal.id}`, updated);
  return { settled: true, signal: updated };
}

export async function settleDueSignals(): Promise<{ checked: number; settledIds: string[] }> {
  const all = await listSignals({ limit: 100 });
  const now = Date.now();
  const due = all.filter((s) => s.outcome === "OPEN" && now >= new Date(s.settleAt).getTime());
  const settledIds: string[] = [];
  for (const s of due) {
    try {
      const res = await settleSignal(s.id, { force: false });
      if (res.settled && res.signal.outcome !== "OPEN") settledIds.push(s.id);
    } catch {
      // continue settling remaining signals
    }
  }
  return { checked: due.length, settledIds };
}
