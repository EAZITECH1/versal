import { NextResponse } from "next/server";
import { getPoolOhlcv, type OhlcvTimeframe } from "@/lib/server/coingecko";
import { resolveSolanaToken } from "@/lib/arbiter/engine";
import { analyzeCandleSeries } from "@/lib/server/technical";
import type { Candle } from "@/lib/types";

const TF_MAP: Record<string, { tf: OhlcvTimeframe; aggregate: number; limit: number }> = {
  "15M": { tf: "minute", aggregate: 15, limit: 60 },
  "1H": { tf: "hour", aggregate: 1, limit: 60 },
  "4H": { tf: "hour", aggregate: 4, limit: 60 },
  "1D": { tf: "day", aggregate: 1, limit: 60 },
};

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const poolParam = searchParams.get("pool")?.trim();
    const tokenParam = searchParams.get("token")?.trim() || "JUP";
    const tfKey = (searchParams.get("tf") || "1H").toUpperCase();
    const cfg = TF_MAP[tfKey] || TF_MAP["1H"];

    let poolAddress = poolParam || "";
    let symbol = tokenParam;
    const traces = [];

    if (!poolAddress) {
      const res = await resolveSolanaToken(tokenParam);
      traces.push(...res.traces);
      poolAddress = res.pools[0]?.address || "";
      symbol = res.resolved?.symbol || tokenParam;
    }

    if (!poolAddress) {
      return NextResponse.json({ error: `No Solana pool found for ${tokenParam}` }, { status: 404 });
    }

    const ohlcv = await getPoolOhlcv(poolAddress, cfg.tf, {
      aggregate: cfg.aggregate,
      limit: cfg.limit,
    });
    traces.push(ohlcv.trace);

    const isDaily = cfg.tf === "day";
    const candles: Candle[] = ohlcv.value.map((b) => ({
      time: isDaily ? new Date(b.t * 1000).toISOString().split("T")[0] : b.t,
      open: b.o,
      high: b.h,
      low: b.l,
      close: b.c,
      volume: b.v,
    }));

    const technicals = candles.length >= 5 ? analyzeCandleSeries(candles) : null;

    return NextResponse.json({
      ok: true,
      symbol,
      pool: poolAddress,
      timeframe: tfKey,
      candles,
      technicals,
      traces,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
