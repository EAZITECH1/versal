import { NextResponse } from "next/server";
import { resolveSolanaToken } from "@/lib/arbiter/engine";
import {
  getPoolOhlcv,
  getTokenHoldersChart,
  getTopTraders,
  type OhlcvBar,
} from "@/lib/server/coingecko";
import { recall } from "@/lib/server/memory";
import { chat } from "@/lib/server/llm";
import { formatPct, formatUsd } from "@/lib/utils";
import type { ApiTrace } from "@/lib/arbiter/types";

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function calcEma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((s, v) => s + v, 0) / period;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return ema;
}

function calcRsi14(closes: number[]): number | null {
  if (closes.length < 15) return null;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= 14; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / 14;
  let avgLoss = losses / 14;
  for (let i = 15; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff >= 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * 13 + gain) / 14;
    avgLoss = (avgLoss * 13 + loss) / 14;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return Number((100 - 100 / (1 + rs)).toFixed(1));
}

function calcVwap(bars: OhlcvBar[]): number | null {
  if (bars.length === 0) return null;
  let pvSum = 0;
  let volSum = 0;
  for (const b of bars) {
    const typical = (b.h + b.l + b.c) / 3;
    const vol = b.v > 0 ? b.v : 0;
    pvSum += typical * vol;
    volSum += vol;
  }
  if (volSum <= 0) return null;
  return pvSum / volSum;
}

function calcAtr14Pct(bars: OhlcvBar[], priceUsd: number): number | null {
  if (bars.length < 15 || priceUsd <= 0) return null;
  const trs: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const cur = bars[i];
    const prev = bars[i - 1];
    const tr = Math.max(
      cur.h - cur.l,
      Math.abs(cur.h - prev.c),
      Math.abs(cur.l - prev.c)
    );
    trs.push(tr);
  }
  const recent = trs.slice(-14);
  if (recent.length === 0) return null;
  const atr = recent.reduce((s, v) => s + v, 0) / recent.length;
  return Number(((atr / priceUsd) * 100).toFixed(2));
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { token?: string };
    const tokenInput = body.token?.trim() || "JUP";

    const resolution = await resolveSolanaToken(tokenInput);
    const pool = resolution.pools[0];

    if (!resolution.resolved || !pool) {
      return NextResponse.json(
        { error: `Could not resolve a live Solana DEX pool for "${tokenInput}".` },
        { status: 404 }
      );
    }

    const mint = resolution.resolved.mint;
    const symbol = resolution.resolved.symbol || tokenInput.toUpperCase();
    const traces: ApiTrace[] = [...resolution.traces];

    const [ohlcvRes, tradersRes, holdersRes, globalMems] = await Promise.all([
      getPoolOhlcv(pool.address, "hour", { limit: 48 }).catch(() => null),
      getTopTraders(mint).catch(() => null),
      getTokenHoldersChart(mint, "7").catch(() => null),
      recall(symbol, { scope: "global", topK: 3 }).catch(() => []),
    ]);

    if (ohlcvRes) traces.push(ohlcvRes.trace);
    if (tradersRes) traces.push(tradersRes.trace);
    if (holdersRes) traces.push(holdersRes.trace);

    const bars = ohlcvRes?.value || [];
    const priceUsd =
      resolution.tokenSnap?.priceUsd ??
      (pool.baseTokenPriceUsd > 0 ? pool.baseTokenPriceUsd : bars[bars.length - 1]?.c || 0);

    const closes = bars.map((b) => b.c).filter((c) => Number.isFinite(c) && c > 0);
    const ema9 = calcEma(closes, 9);
    const ema21 = calcEma(closes, 21);
    const emaTrend: "BULLISH" | "BEARISH" | "NEUTRAL" =
      ema9 && ema21
        ? ema9 > ema21 * 1.002
          ? "BULLISH"
          : ema9 < ema21 * 0.998
          ? "BEARISH"
          : "NEUTRAL"
        : "NEUTRAL";

    const rsi14 = calcRsi14(closes);
    const vwap24h = calcVwap(bars.slice(-24));
    const vwapDiffPct =
      vwap24h && vwap24h > 0 && priceUsd > 0
        ? Number((((priceUsd - vwap24h) / vwap24h) * 100).toFixed(2))
        : null;

    const atr14Pct = calcAtr14Pct(bars, priceUsd);

    const totalTxns = pool.txns24h.buys + pool.txns24h.sells;
    const buyRatioPct =
      totalTxns > 0 ? Number(((pool.txns24h.buys / totalTxns) * 100).toFixed(1)) : null;

    const volLiqRatio =
      pool.reserveUsd > 0 ? Number((pool.volume24hUsd / pool.reserveUsd).toFixed(2)) : null;

    const holders7dChangePct = holdersRes?.value?.changePct ?? null;

    let smartMoneyStatus: "accumulating" | "mixed" | "exited" | "unavailable" = "unavailable";
    if (tradersRes && tradersRes.value.length > 0) {
      const top = tradersRes.value.slice(0, 10);
      const holding = top.filter((t) => t.remainingTokens > 0).length;
      const ratio = holding / top.length;
      smartMoneyStatus = ratio >= 0.5 ? "accumulating" : ratio >= 0.2 ? "mixed" : "exited";
    }

    const mem0WarningsCount = globalMems.filter(
      (m) => m.severity === "rug" || m.severity === "loss"
    ).length;

    // Deterministic Strategy Classification
    let strategy:
      | "Momentum Breakout"
      | "VWAP Mean-Reversion"
      | "Range Continuation"
      | "Defensive / High-Volatility" = "Range Continuation";
    let rrMultiplier = 1.8;

    if (
      mem0WarningsCount > 0 ||
      pool.reserveUsd < 50_000 ||
      (atr14Pct !== null && atr14Pct > 7) ||
      (rsi14 !== null && rsi14 > 78)
    ) {
      strategy = "Defensive / High-Volatility";
      rrMultiplier = 1.5;
    } else if (
      emaTrend === "BULLISH" &&
      (vwapDiffPct === null || vwapDiffPct >= 0) &&
      (buyRatioPct === null || buyRatioPct >= 52) &&
      (rsi14 === null || (rsi14 >= 50 && rsi14 <= 75))
    ) {
      strategy = "Momentum Breakout";
      rrMultiplier = 2.0;
    } else if (
      (vwapDiffPct !== null && vwapDiffPct < -1) &&
      (rsi14 !== null && rsi14 < 45) &&
      (buyRatioPct === null || buyRatioPct >= 46)
    ) {
      strategy = "VWAP Mean-Reversion";
      rrMultiplier = 1.8;
    }

    // Volatility-calibrated Target & Stop from 14h ATR%
    const baseAtr = atr14Pct && atr14Pct > 0 ? atr14Pct : 3.5;
    const stopPct = clamp(Math.round(baseAtr * 1.6), 3, 15);
    const targetPct = clamp(Math.round(stopPct * rrMultiplier), 5, 30);
    const riskReward = Number((targetPct / stopPct).toFixed(2));

    const fallbackThesis = [
      `${strategy} setup on ${symbol}/${pool.dex}:`,
      ema9 && ema21 ? `EMA-9/21 ${emaTrend.toLowerCase()}` : null,
      rsi14 !== null ? `RSI-14 at ${rsi14}` : null,
      vwapDiffPct !== null ? `${formatPct(vwapDiffPct)} vs 24h VWAP` : null,
      buyRatioPct !== null ? `${buyRatioPct}% 24h buy flow` : null,
      atr14Pct !== null ? `${atr14Pct}% 14h ATR volatility` : null,
      `supporting +${targetPct}% / -${stopPct}% (${riskReward}x R:R) on ${formatUsd(pool.reserveUsd, { compact: true })} liquidity.`,
    ]
      .filter(Boolean)
      .join(" ");

    const systemPrompt = `You are Versal's quantitative Solana signal synthesizer.
Write a crisp 1-2 sentence LONG trade thesis grounded ONLY in the exact numbers below.
Rules:
- Return strict JSON: {"thesis": "..."}.
- Cite the chosen strategy, key technical/on-chain readings (RSI-14, EMA-9/21, VWAP, ATR-14, buy flow, or liquidity), and any Mem0 warning.
- Keep under 220 characters if possible, plain and direct. Never invent metrics.`;

    const contextPrompt = `Token: ${symbol} (${mint}) on ${pool.dex}
Price: ${formatUsd(priceUsd)} | 24h Change: ${formatPct(pool.priceChange24hPct)}
Pool Liquidity: ${formatUsd(pool.reserveUsd, { compact: true })} | 24h Vol: ${formatUsd(pool.volume24hUsd, { compact: true })} (Vol/Liq: ${volLiqRatio ?? "N/A"}x)
Strategy Selected: ${strategy} | Target +${targetPct}% / Stop -${stopPct}% (${riskReward}x R:R)
Technical Indicators (48h CoinGecko OHLCV):
- EMA-9 vs EMA-21 Trend: ${emaTrend} (EMA9=${ema9 ? formatUsd(ema9) : "N/A"}, EMA21=${ema21 ? formatUsd(ema21) : "N/A"})
- RSI-14: ${rsi14 ?? "N/A"}
- Distance vs 24h VWAP: ${vwapDiffPct !== null ? formatPct(vwapDiffPct) : "N/A"}
- 14h ATR Volatility: ${atr14Pct !== null ? `${atr14Pct}%` : "N/A"}
On-Chain Flow & Memory:
- 24h Buy Ratio: ${buyRatioPct !== null ? `${buyRatioPct}%` : "N/A"} (${pool.txns24h.buys} buys / ${pool.txns24h.sells} sells)
- 7d Unique Holders Delta: ${holders7dChangePct !== null ? formatPct(holders7dChangePct) : "N/A"}
- Smart-Money Top Traders: ${smartMoneyStatus}
- Mem0 Prior Warnings: ${mem0WarningsCount}`;

    let thesis = fallbackThesis;
    const rawLlm = await chat(systemPrompt, contextPrompt, {
      maxTokens: 180,
      temperature: 0.25,
      timeoutMs: 10_000,
      json: true,
    });
    if (rawLlm) {
      try {
        const parsed = JSON.parse(rawLlm) as { thesis?: string };
        if (parsed?.thesis && typeof parsed.thesis === "string" && parsed.thesis.trim().length > 12) {
          thesis = parsed.thesis.trim();
        }
      } catch {
        // Keep deterministic fallback if LLM didn't return valid JSON
      }
    }

    return NextResponse.json({
      ok: true,
      signalDraft: {
        token: tokenInput,
        symbol,
        mint,
        priceUsd,
        targetPct,
        stopPct,
        riskReward,
        strategy,
        thesis,
        indicators: {
          rsi14,
          ema9,
          ema21,
          emaTrend,
          vwap24h,
          vwapDiffPct,
          atr14Pct,
          buyRatioPct,
          volLiqRatio,
          reserveUsd: pool.reserveUsd,
          volume24hUsd: pool.volume24hUsd,
          priceChange24hPct: pool.priceChange24hPct,
          holders7dChangePct,
          smartMoneyStatus,
          mem0WarningsCount,
        },
      },
      traces,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
