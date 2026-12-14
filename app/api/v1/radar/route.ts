import { NextResponse } from "next/server";
import {
  CURATED_SOLANA_RWAS,
  getMegafilterPools,
  getNewSolanaPools,
  getTokenPools,
  getTrendingSolanaPools,
  type PoolSnapshot,
  type TokenRef,
} from "@/lib/server/coingecko";
import type { ApiTrace, RadarPool, Verdict } from "@/lib/arbiter/types";

function quickScreen(p: PoolSnapshot, tokens: Record<string, TokenRef>, isRwa = false): RadarPool {
  const ref = tokens[p.baseMint];
  const baseSymbol = ref?.symbol || p.name.split("/")[0]?.trim() || "TOKEN";
  const baseName = ref?.name || baseSymbol;
  const ageHours = p.createdAt ? +((Date.now() - new Date(p.createdAt).getTime()) / 3_600_000).toFixed(1) : null;

  const flags: string[] = [];
  let verdict: Verdict = "APPROVE";

  if (p.reserveUsd < 50_000) {
    verdict = "VETO";
    flags.push("Liquidity < $50k");
  } else if (p.reserveUsd < 150_000) {
    verdict = "CAUTION";
    flags.push("Moderate liquidity");
  }

  if (ageHours !== null && ageHours < 24) {
    if (verdict === "APPROVE") verdict = "CAUTION";
    flags.push(`New pool (${ageHours}h)`);
  }

  if (p.reserveUsd > 0 && p.volume24hUsd / p.reserveUsd > 25 && p.reserveUsd < 500_000) {
    if (verdict === "APPROVE") verdict = "CAUTION";
    flags.push("High vol/liq ratio");
  }

  if (flags.length === 0) flags.push("Liquid pool");

  return {
    address: p.address,
    name: p.name,
    dex: p.dex,
    baseMint: p.baseMint,
    baseSymbol,
    baseName,
    priceUsd: p.baseTokenPriceUsd,
    reserveUsd: p.reserveUsd,
    volume24hUsd: p.volume24hUsd,
    priceChange24hPct: p.priceChange24hPct,
    priceChange1hPct: p.priceChange1hPct,
    createdAt: p.createdAt,
    ageHours,
    quickVerdict: verdict,
    quickFlags: flags,
    isRwa,
  };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const tab = searchParams.get("tab") || "trending";
    const traces: ApiTrace[] = [];

    if (tab === "rwas") {
      const results = await Promise.all(
        CURATED_SOLANA_RWAS.map(async (r) => {
          const poolsRes = await getTokenPools(r.mint).catch(() => null);
          return { meta: r, poolsRes };
        })
      );

      const pools: RadarPool[] = [];
      for (const { meta, poolsRes } of results) {
        if (!poolsRes) continue;
        traces.push(poolsRes.trace);
        const top = poolsRes.value[0];
        if (!top) continue;
        const screened = quickScreen(
          top,
          {
            [meta.mint]: {
              mint: meta.mint,
              symbol: meta.symbol,
              name: meta.name,
              coingeckoCoinId: null,
              imageUrl: null,
            },
          },
          true
        );
        screened.quickFlags = [meta.category, ...screened.quickFlags];
        pools.push(screened);
      }
      return NextResponse.json({ ok: true, tab, pools, traces });
    }

    if (tab === "new") {
      const newRes = await getNewSolanaPools();
      traces.push(newRes.trace);
      const pools = newRes.value.pools.slice(0, 20).map((p) => quickScreen(p, newRes.value.tokens));
      return NextResponse.json({ ok: true, tab, pools, traces });
    }

    const mega = await getMegafilterPools({ minLiquidityUsd: 25_000 });
    if (mega) {
      traces.push(mega.trace);
      const pools = mega.value.pools.slice(0, 20).map((p) => quickScreen(p, mega.value.tokens));
      return NextResponse.json({ ok: true, tab, pools, traces });
    }

    const trending = await getTrendingSolanaPools();
    traces.push(trending.trace);
    const pools = trending.value.pools.slice(0, 20).map((p) => quickScreen(p, trending.value.tokens));
    return NextResponse.json({ ok: true, tab, pools, traces });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
