import { NextResponse } from "next/server";
import {
  getToken,
  getTokenPools,
  getTrendingSolanaPools,
  searchSolanaPools,
  type PoolSnapshot,
  type TokenRef,
} from "@/lib/server/coingecko";
import { isLikelySolanaAddress } from "@/lib/server/solana";
import type { ApiTrace, TokenSearchItem } from "@/lib/arbiter/types";

function sanitizeImageUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith("http")) return null;
  if (trimmed.includes("missing.png")) return null;
  return trimmed;
}

function extractQuoteSymbol(poolName: string, quoteRef?: TokenRef): string {
  if (quoteRef?.symbol?.trim()) return quoteRef.symbol.trim();
  const right = poolName.split("/")[1];
  if (!right) return "SOL";
  const cleaned = right
    .replace(/\d+(\.\d+)?%/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "SOL";
}

function computeAgeHours(createdAt: string | null): number | null {
  if (!createdAt) return null;
  const ms = Date.parse(createdAt);
  if (!Number.isFinite(ms)) return null;
  const hrs = (Date.now() - ms) / 3_600_000;
  return hrs >= 0 ? Number(hrs.toFixed(1)) : null;
}

function poolToItem(pool: PoolSnapshot, tokens: Record<string, TokenRef>): TokenSearchItem {
  const baseRef = tokens[pool.baseMint];
  const quoteRef = tokens[pool.quoteMint];
  const fallbackSymbol = pool.name.split("/")[0]?.trim() || "TOKEN";

  return {
    mint: pool.baseMint,
    symbol: baseRef?.symbol?.trim() || fallbackSymbol,
    quoteSymbol: extractQuoteSymbol(pool.name, quoteRef),
    name: baseRef?.name?.trim() || baseRef?.symbol?.trim() || fallbackSymbol,
    imageUrl: sanitizeImageUrl(baseRef?.imageUrl),
    dex: pool.dex || "solana",
    poolAddress: pool.address,
    priceUsd: pool.baseTokenPriceUsd > 0 ? pool.baseTokenPriceUsd : null,
    reserveUsd: pool.reserveUsd,
    volume24hUsd: pool.volume24hUsd,
    fdvUsd: pool.fdvUsd,
    marketCapUsd: pool.marketCapUsd,
    priceChange24hPct: Number.isFinite(pool.priceChange24hPct) ? pool.priceChange24hPct : null,
    createdAt: pool.createdAt,
    ageHours: computeAgeHours(pool.createdAt),
  };
}

function dedupeByMint(items: TokenSearchItem[], qLower?: string): TokenSearchItem[] {
  const map = new Map<string, TokenSearchItem>();
  for (const item of items) {
    if (!item.mint) continue;
    const existing = map.get(item.mint);
    if (!existing || item.reserveUsd > existing.reserveUsd) {
      map.set(item.mint, item);
    }
  }
  const list = Array.from(map.values());
  if (!qLower) return list;

  return list.sort((a, b) => {
    const aExact = a.symbol.toLowerCase() === qLower ? 1 : 0;
    const bExact = b.symbol.toLowerCase() === qLower ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    return b.reserveUsd - a.reserveUsd;
  });
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();
    const traces: ApiTrace[] = [];

    if (!q) {
      const trending = await getTrendingSolanaPools();
      traces.push(trending.trace);
      const mapped = trending.value.pools.map((p) => poolToItem(p, trending.value.tokens));
      const items = dedupeByMint(mapped).slice(0, 12);
      return NextResponse.json({ ok: true, mode: "trending", items, traces });
    }

    if (isLikelySolanaAddress(q)) {
      const [tokRes, poolsRes] = await Promise.all([
        getToken(q).catch(() => null),
        getTokenPools(q).catch(() => null),
      ]);
      if (tokRes) traces.push(tokRes.trace);
      if (poolsRes) traces.push(poolsRes.trace);

      const tok = tokRes?.value || null;
      const topPool = poolsRes?.value?.[0] || null;

      if (tok || topPool) {
        const item: TokenSearchItem = {
          mint: tok?.address || topPool?.baseMint || q,
          symbol: tok?.symbol?.trim() || topPool?.name.split("/")[0]?.trim() || "TOKEN",
          quoteSymbol: topPool ? extractQuoteSymbol(topPool.name) : "SOL",
          name: tok?.name?.trim() || tok?.symbol?.trim() || "Solana Token",
          imageUrl: sanitizeImageUrl(tok?.imageUrl),
          dex: topPool?.dex || "solana",
          poolAddress: topPool?.address || "",
          priceUsd: tok?.priceUsd ?? (topPool && topPool.baseTokenPriceUsd > 0 ? topPool.baseTokenPriceUsd : null),
          reserveUsd: topPool?.reserveUsd ?? tok?.totalReserveUsd ?? 0,
          volume24hUsd: topPool?.volume24hUsd ?? tok?.volume24hUsd ?? 0,
          fdvUsd: tok?.fdvUsd ?? topPool?.fdvUsd ?? null,
          marketCapUsd: tok?.marketCapUsd ?? topPool?.marketCapUsd ?? null,
          priceChange24hPct: topPool && Number.isFinite(topPool.priceChange24hPct) ? topPool.priceChange24hPct : null,
          createdAt: topPool?.createdAt ?? null,
          ageHours: computeAgeHours(topPool?.createdAt ?? null),
        };
        return NextResponse.json({ ok: true, mode: "mint", items: [item], traces });
      }

      const fallbackSearch = await searchSolanaPools(q);
      traces.push(fallbackSearch.trace);
      const fallbackItems = dedupeByMint(
        fallbackSearch.value.pools.map((p) => poolToItem(p, fallbackSearch.value.tokens))
      ).slice(0, 10);
      return NextResponse.json({ ok: true, mode: "mint", items: fallbackItems, traces });
    }

    const searched = await searchSolanaPools(q);
    traces.push(searched.trace);
    const mapped = searched.value.pools.map((p) => poolToItem(p, searched.value.tokens));
    const items = dedupeByMint(mapped, q.toLowerCase()).slice(0, 10);

    return NextResponse.json({ ok: true, mode: "search", items, traces });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
