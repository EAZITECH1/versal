/**
 * Official CoinGecko TypeScript SDK client (@coingecko/coingecko-typescript) — server-only.
 *
 * Uses one reusable Coingecko SDK instance configured from `COINGECKO_API_KEY`
 * (`environment: "pro"` default, or `"demo"` when `COINGECKO_API_TIER=demo`).
 * Relies on the SDK's built-in `maxRetries` and catches `Coingecko.RateLimitError`,
 * `Coingecko.NotFoundError`, and `Coingecko.APIError`.
 *
 * Every call returns its parsed value together with a `SourceRef` and `ApiTrace`
 * so the "Show the API" drawer and tamper-evident receipts cite the exact endpoint.
 */
import "server-only";
import crypto from "crypto";
import Coingecko from "@coingecko/coingecko-typescript";
import { kvGet, kvSet } from "@/lib/server/kv";
import type { ApiTrace, NewsContextItem, SourceRef } from "@/lib/arbiter/types";

export const SOLANA = "solana";
export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export type CoinGeckoTier = "pro" | "demo" | "geckoterminal-free";

export interface Sourced<T> {
  value: T;
  source: SourceRef & { provider: "coingecko" };
  trace: ApiTrace;
}

export class CoinGeckoError extends Error {
  constructor(message: string, public status?: number, public endpoint?: string) {
    super(message);
  }
}

export function getCoinGeckoMode(): { configured: boolean; tier: "pro" | "demo" | "free" } {
  const key = process.env.COINGECKO_API_KEY?.trim();
  if (!key) return { configured: false, tier: "free" };
  const tier = (process.env.COINGECKO_API_TIER || "pro").toLowerCase();
  return tier === "demo" ? { configured: true, tier: "demo" } : { configured: true, tier: "pro" };
}

export function isCoinGeckoConfigured(): boolean {
  return Boolean(process.env.COINGECKO_API_KEY?.trim());
}

// ---------------------------------------------------------------------------
// Reusable SDK client instance(s)
// ---------------------------------------------------------------------------
let sdkClient: Coingecko | null = null;
let sdkClientSig = "";
let gtFallbackClient: Coingecko | null = null;

function getSdkClient(): { client: Coingecko; tier: CoinGeckoTier } {
  const key = process.env.COINGECKO_API_KEY?.trim() || "";
  const mode = getCoinGeckoMode();
  const sig = `${mode.tier}:${key.slice(0, 8)}`;

  if (mode.tier === "pro" && key) {
    if (!sdkClient || sdkClientSig !== sig) {
      sdkClient = new Coingecko({
        proAPIKey: key,
        environment: "pro",
        maxRetries: 2,
        timeout: 12_000,
      });
      sdkClientSig = sig;
    }
    return { client: sdkClient, tier: "pro" };
  }

  if (mode.tier === "demo" && key) {
    if (!sdkClient || sdkClientSig !== sig) {
      sdkClient = new Coingecko({
        demoAPIKey: key,
        environment: "demo",
        maxRetries: 2,
        timeout: 12_000,
      });
      sdkClientSig = sig;
    }
    return { client: sdkClient, tier: "demo" };
  }

  if (!gtFallbackClient) {
    gtFallbackClient = new Coingecko({
      demoAPIKey: "keyless",
      baseURL: "https://api.geckoterminal.com/api/v2",
      defaultHeaders: { Accept: "application/json;version=20230203" },
      maxRetries: 2,
      timeout: 12_000,
    });
  }
  return { client: gtFallbackClient, tier: "geckoterminal-free" };
}

// ---------------------------------------------------------------------------
// In-memory + KV TTL cache & in-flight deduplication
// ---------------------------------------------------------------------------
const memCache = new Map<string, { at: number; ttl: number; data: unknown; fetchedAt: string; tier: CoinGeckoTier }>();
const inflight = new Map<string, Promise<{ data: unknown; fetchedAt: string; status: number; tier: CoinGeckoTier }>>();

async function runCachedSdk<T>(
  endpoint: string,
  ttlMs: number,
  summaryLabel: string,
  executor: (client: Coingecko, tier: CoinGeckoTier) => Promise<T>
): Promise<Sourced<T>> {
  const { client, tier } = getSdkClient();
  const cacheKey = `${tier}:${endpoint}`;
  const started = Date.now();
  const now = Date.now();

  const hit = memCache.get(cacheKey);
  if (hit && now - hit.at < hit.ttl) {
    return {
      value: hit.data as T,
      source: { provider: "coingecko", endpoint, fetchedAt: hit.fetchedAt },
      trace: {
        provider: "coingecko",
        endpoint,
        tier: hit.tier,
        fetchedAt: hit.fetchedAt,
        status: "cached",
        durationMs: Date.now() - started,
        summary: summaryLabel || "Cached CoinGecko SDK response",
      },
    };
  }

  const kvKey = `cg:${crypto.createHash("sha1").update(cacheKey).digest("hex").slice(0, 16)}`;
  const kvHit = await kvGet<{ at: number; data: unknown; fetchedAt: string; tier: CoinGeckoTier }>(kvKey).catch(() => null);
  if (kvHit && now - kvHit.at < ttlMs) {
    memCache.set(cacheKey, { ...kvHit, ttl: ttlMs });
    return {
      value: kvHit.data as T,
      source: { provider: "coingecko", endpoint, fetchedAt: kvHit.fetchedAt },
      trace: {
        provider: "coingecko",
        endpoint,
        tier: kvHit.tier,
        fetchedAt: kvHit.fetchedAt,
        status: "cached",
        durationMs: Date.now() - started,
        summary: summaryLabel || "Cached CoinGecko SDK response",
      },
    };
  }

  let p = inflight.get(cacheKey);
  if (!p) {
    p = (async () => {
      try {
        const data = await executor(client, tier);
        return { data, fetchedAt: new Date().toISOString(), status: 200, tier };
      } catch (err) {
        if (err instanceof Coingecko.RateLimitError) {
          throw new CoinGeckoError("CoinGecko rate limit (429)", 429, endpoint);
        }
        if (err instanceof Coingecko.NotFoundError) {
          throw new CoinGeckoError(`CoinGecko resource not found: ${endpoint}`, 404, endpoint);
        }
        if (err instanceof Coingecko.APIError) {
          throw new CoinGeckoError(`CoinGecko API error (${err.status}): ${err.message}`, err.status, endpoint);
        }
        throw err instanceof Error ? err : new CoinGeckoError(String(err), undefined, endpoint);
      }
    })();
    inflight.set(cacheKey, p);
  }

  try {
    const { data, fetchedAt, status, tier: usedTier } = await p;
    memCache.set(cacheKey, { at: Date.now(), ttl: ttlMs, data, fetchedAt, tier: usedTier });
    kvSet(kvKey, { at: Date.now(), data, fetchedAt, tier: usedTier }).catch(() => undefined);
    return {
      value: data as T,
      source: { provider: "coingecko", endpoint, fetchedAt },
      trace: {
        provider: "coingecko",
        endpoint,
        tier: usedTier,
        fetchedAt,
        status,
        durationMs: Date.now() - started,
        summary: summaryLabel || "Live CoinGecko SDK call",
      },
    };
  } finally {
    inflight.delete(cacheKey);
  }
}

// ---------------------------------------------------------------------------
// Parsed domain types
// ---------------------------------------------------------------------------
export interface PoolSnapshot {
  address: string;
  name: string;
  dex: string;
  baseMint: string;
  quoteMint: string;
  baseTokenPriceUsd: number;
  quoteTokenPriceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  volume1hUsd: number;
  priceChange24hPct: number;
  priceChange1hPct: number;
  txns24h: { buys: number; sells: number };
  fdvUsd: number | null;
  marketCapUsd: number | null;
  createdAt: string | null;
}

export interface TokenSnapshot {
  address: string;
  name: string;
  symbol: string;
  decimals: number | null;
  priceUsd: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  totalReserveUsd: number | null;
  coingeckoCoinId: string | null;
  imageUrl: string | null;
}

export interface TokenSecurity {
  gtScore: number | null;
  gtScoreDetails: Record<string, number> | null;
  gtVerified: boolean | null;
  mintAuthority: "yes" | "no" | null;
  freezeAuthority: "yes" | "no" | null;
  isHoneypot: boolean | null;
  developerHoldingPct: number | null;
  developerAddress: string | null;
  holdersCount: number | null;
  top10Pct: number | null;
  websites: string[];
  twitter: string | null;
  categories: string[];
  coingeckoCoinId: string | null;
  imageUrl: string | null;
}

export interface HolderRow {
  rank: number;
  address: string;
  label: string | null;
  percentage: number;
  valueUsd: number | null;
}

export interface TopTraderRow {
  address: string;
  boughtUsd: number;
  soldUsd: number;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  remainingTokens: number;
}

export interface OhlcvBar {
  t: number; // unix seconds
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface TokenRef {
  mint: string;
  symbol: string;
  name: string;
  coingeckoCoinId: string | null;
  imageUrl: string | null;
}

export interface PoolLiquidityFlow {
  adds24hUsd: number;
  removes24hUsd: number;
  netFlow24hUsd: number;
  removes60mUsd: number;
  addCount: number;
  removeCount: number;
  latestEventAt: string | null;
}

export interface HoldersTrend {
  startHolders: number;
  endHolders: number;
  changePct: number;
  points: number;
  days: string;
}

export interface WalletTradeRow {
  kind: string;
  blockTimestamp: string;
  volumeUsd: number;
  txHash: string;
  poolAddress: string;
  poolDex: string;
  fromTokenAddress: string;
  toTokenAddress: string;
}

// ---------------------------------------------------------------------------
// Defensive parsers
// ---------------------------------------------------------------------------
const num = (v: unknown): number => {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
};
const numOrNull = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
};
const stripNet = (id: unknown): string => {
  const s = String(id ?? "");
  const i = s.indexOf("_");
  return i >= 0 ? s.slice(i + 1) : s;
};
const yesNo = (v: unknown): "yes" | "no" | null => {
  if (v === true || v === "yes") return "yes";
  if (v === false || v === "no") return "no";
  return null;
};

type JsonApiItem = { id?: string; type?: string; attributes?: Record<string, any>; relationships?: Record<string, any> };

function parsePool(item: JsonApiItem): PoolSnapshot {
  const a = item.attributes || {};
  const r = item.relationships || {};
  return {
    address: a.address || stripNet(item.id),
    name: a.name || "",
    dex: r.dex?.data?.id || "",
    baseMint: stripNet(r.base_token?.data?.id),
    quoteMint: stripNet(r.quote_token?.data?.id),
    baseTokenPriceUsd: num(a.base_token_price_usd),
    quoteTokenPriceUsd: num(a.quote_token_price_usd),
    reserveUsd: num(a.reserve_in_usd),
    volume24hUsd: num(a.volume_usd?.h24 ?? a.h24_volume_usd),
    volume1hUsd: num(a.volume_usd?.h1),
    priceChange24hPct: num(a.price_change_percentage?.h24),
    priceChange1hPct: num(a.price_change_percentage?.h1),
    txns24h: { buys: num(a.transactions?.h24?.buys), sells: num(a.transactions?.h24?.sells) },
    fdvUsd: numOrNull(a.fdv_usd),
    marketCapUsd: numOrNull(a.market_cap_usd),
    createdAt: a.pool_created_at || null,
  };
}

function parseIncludedTokens(included: JsonApiItem[] | undefined): Record<string, TokenRef> {
  const out: Record<string, TokenRef> = {};
  for (const it of included || []) {
    if (it.type !== "token") continue;
    const mint = it.attributes?.address || stripNet(it.id);
    out[mint] = {
      mint,
      symbol: it.attributes?.symbol || "",
      name: it.attributes?.name || "",
      coingeckoCoinId: it.attributes?.coingecko_coin_id || null,
      imageUrl: it.attributes?.image_url || null,
    };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Curated + live RWA detection (Solana tokenized stocks & treasuries)
// ---------------------------------------------------------------------------
const KNOWN_RWA_TICKERS = new Set([
  "TSLAX",
  "NVDAX",
  "AAPLX",
  "CRCLX",
  "SPYX",
  "QQQX",
  "MSTRX",
  "GOOGLX",
  "AMZNX",
  "METAX",
  "COINX",
  "USDY",
  "OUSG",
  "PAXG",
  "XAUT",
]);

export const CURATED_SOLANA_RWAS: Array<{ symbol: string; name: string; mint: string; category: string }> = [
  { symbol: "TSLAx", name: "Tesla xStock (Solana)", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", category: "Tokenized Stock" },
  { symbol: "NVDAx", name: "NVIDIA xStock (Solana)", mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", category: "Tokenized Stock" },
  { symbol: "SPYx", name: "SP500 xStock (Solana)", mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", category: "Tokenized ETF" },
  { symbol: "USDY", name: "Ondo US Dollar Yield", mint: "A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6", category: "Tokenized Treasury" },
];

export async function detectSolanaRwa(
  symbol: string,
  categories: string[],
  coingeckoCoinId: string | null
): Promise<{ isRwa: boolean; rwaLabel: string | null }> {
  const catText = categories.join(" ").toLowerCase();
  if (
    catText.includes("real world asset") ||
    catText.includes("rwa") ||
    catText.includes("tokenized stock") ||
    catText.includes("xstock") ||
    catText.includes("tokenized treasury") ||
    catText.includes("tokenized commodities")
  ) {
    return { isRwa: true, rwaLabel: categories[0] || "Tokenized RWA" };
  }

  const upper = symbol.toUpperCase();
  if (KNOWN_RWA_TICKERS.has(upper)) {
    return { isRwa: true, rwaLabel: upper.endsWith("X") ? "Tokenized Stock / ETF" : "Tokenized Treasury / Commodity" };
  }

  if (getCoinGeckoMode().tier === "pro" && coingeckoCoinId) {
    try {
      const rwas = await runCachedSdk(
        "/rwas/list",
        3_600_000,
        "Check CoinGecko RWA registry",
        (c) => c.rwas.getList()
      );
      const hit = (rwas.value || []).find((x) => x.id === coingeckoCoinId);
      if (hit) return { isRwa: true, rwaLabel: "CoinGecko RWA Registry" };
    } catch {
      // ignore if RWA lookup fails
    }
  }

  return { isRwa: false, rwaLabel: null };
}

// ---------------------------------------------------------------------------
// Public API (powered by @coingecko/coingecko-typescript)
// ---------------------------------------------------------------------------

/** Solana pool search by free text (ticker, name or address). */
export async function searchSolanaPools(
  query: string
): Promise<Sourced<{ pools: PoolSnapshot[]; tokens: Record<string, TokenRef> }>> {
  const endpoint = `/onchain/search/pools?query=${encodeURIComponent(query)}&network=${SOLANA}&include=base_token,quote_token,dex`;
  const res = await runCachedSdk<{ data?: JsonApiItem[]; included?: JsonApiItem[] }>(
    endpoint,
    90_000,
    `Search Solana pools for "${query}"`,
    (c, tier) =>
      tier === "pro"
        ? c.onchain.search.pools.get({ query, network: SOLANA, include: "base_token,quote_token,dex" })
        : c.get("/search/pools", { query: { query, network: SOLANA, include: "base_token,quote_token,dex" } })
  );
  return {
    value: { pools: (res.value.data || []).map(parsePool), tokens: parseIncludedTokens(res.value.included) },
    source: res.source,
    trace: res.trace,
  };
}

export async function getToken(mint: string): Promise<Sourced<TokenSnapshot>> {
  const endpoint = `/onchain/networks/${SOLANA}/tokens/${mint}`;
  const res = await runCachedSdk<{ data?: JsonApiItem }>(
    endpoint,
    60_000,
    "Token price & reserve snapshot",
    (c, tier) =>
      tier === "pro"
        ? c.onchain.networks.tokens.getAddress(mint, { network: SOLANA })
        : c.get(`/networks/${SOLANA}/tokens/${mint}`)
  );
  const a = res.value.data?.attributes || {};
  return {
    value: {
      address: a.address || mint,
      name: a.name || "",
      symbol: a.symbol || "",
      decimals: numOrNull(a.decimals),
      priceUsd: numOrNull(a.price_usd),
      fdvUsd: numOrNull(a.fdv_usd),
      marketCapUsd: numOrNull(a.market_cap_usd),
      volume24hUsd: numOrNull(a.volume_usd?.h24),
      totalReserveUsd: numOrNull(a.total_reserve_in_usd),
      coingeckoCoinId: a.coingecko_coin_id || null,
      imageUrl: a.image_url || null,
    },
    source: res.source,
    trace: res.trace,
  };
}

export async function getTokenPools(mint: string): Promise<Sourced<PoolSnapshot[]>> {
  const endpoint = `/onchain/networks/${SOLANA}/tokens/${mint}/pools`;
  const res = await runCachedSdk<{ data?: JsonApiItem[] }>(
    endpoint,
    60_000,
    "Fetch top DEX pools for token",
    (c, tier) =>
      tier === "pro"
        ? c.onchain.networks.tokens.pools.get(mint, {
            network: SOLANA,
            include: "base_token,quote_token,dex",
            sort: "h24_volume_usd_liquidity_desc",
          })
        : c.get(`/networks/${SOLANA}/tokens/${mint}/pools`, {
            query: { include: "base_token,quote_token,dex", sort: "h24_volume_usd_liquidity_desc" },
          })
  );
  return { value: (res.value.data || []).map(parsePool), source: res.source, trace: res.trace };
}

export async function getPool(poolAddress: string): Promise<Sourced<PoolSnapshot>> {
  const endpoint = `/onchain/networks/${SOLANA}/pools/${poolAddress}`;
  const res = await runCachedSdk<{ data?: JsonApiItem }>(
    endpoint,
    45_000,
    "Fetch Solana pool reserves & volume",
    (c, tier) =>
      tier === "pro"
        ? c.onchain.networks.pools.getAddress(poolAddress, { network: SOLANA })
        : c.get(`/networks/${SOLANA}/pools/${poolAddress}`)
  );
  return { value: parsePool(res.value.data || {}), source: res.source, trace: res.trace };
}

export async function getTokenSecurity(mint: string): Promise<Sourced<TokenSecurity>> {
  const endpoint = `/onchain/networks/${SOLANA}/tokens/${mint}/info`;
  const res = await runCachedSdk<{ data?: JsonApiItem }>(
    endpoint,
    300_000,
    "Fetch GT score, mint/freeze authority & holders",
    (c, tier) =>
      tier === "pro"
        ? c.onchain.networks.tokens.info.get(mint, { network: SOLANA })
        : c.get(`/networks/${SOLANA}/tokens/${mint}/info`)
  );
  const a = res.value.data?.attributes || {};
  const holders = a.holders || {};
  const dist = holders.distribution_percentage || {};
  return {
    value: {
      gtScore: numOrNull(a.gt_score),
      gtScoreDetails: a.gt_score_details || null,
      gtVerified: typeof a.gt_verified === "boolean" ? a.gt_verified : null,
      mintAuthority: yesNo(a.mint_authority),
      freezeAuthority: yesNo(a.freeze_authority),
      isHoneypot: yesNo(a.is_honeypot) === "yes" ? true : yesNo(a.is_honeypot) === "no" ? false : null,
      developerHoldingPct: numOrNull(a.developer_holding_percentage),
      developerAddress: a.developer_address || null,
      holdersCount: numOrNull(holders.count),
      top10Pct: numOrNull(dist.top_10),
      websites: Array.isArray(a.websites) ? a.websites : [],
      twitter: a.twitter_handle || null,
      categories: Array.isArray(a.categories) ? a.categories : [],
      coingeckoCoinId: a.coingecko_coin_id || null,
      imageUrl: a.image_url || null,
    },
    source: res.source,
    trace: res.trace,
  };
}

/** Pro/Analyst endpoint. Returns null gracefully if unavailable on free/demo tier. */
export async function getTopHolders(mint: string, limit = 15): Promise<Sourced<HolderRow[]> | null> {
  if (getCoinGeckoMode().tier !== "pro") return null;
  try {
    const endpoint = `/onchain/networks/${SOLANA}/tokens/${mint}/top_holders?holders=${limit}`;
    const res = await runCachedSdk<{ data?: JsonApiItem }>(
      endpoint,
      300_000,
      `Fetch top ${limit} token holders`,
      (c) => c.onchain.networks.tokens.topHolders.get(mint, { network: SOLANA, holders: String(limit) })
    );
    const list: any[] = res.value.data?.attributes?.holders || [];
    return {
      value: list.map((h, i) => ({
        rank: num(h.rank) || i + 1,
        address: h.address || "",
        label: h.label || null,
        percentage: num(h.percentage),
        valueUsd: numOrNull(h.value),
      })),
      source: res.source,
      trace: res.trace,
    };
  } catch {
    return null;
  }
}

/** Pro/Analyst endpoint. Returns null gracefully if unavailable on free/demo tier. */
export async function getTopTraders(mint: string): Promise<Sourced<TopTraderRow[]> | null> {
  if (getCoinGeckoMode().tier !== "pro") return null;
  try {
    const endpoint = `/onchain/networks/${SOLANA}/tokens/${mint}/top_traders`;
    const res = await runCachedSdk<{ data?: JsonApiItem }>(
      endpoint,
      180_000,
      "Check smart-money top traders",
      (c) => c.onchain.networks.tokens.topTraders.get(mint, { network_id: SOLANA })
    );
    const list: any[] = res.value.data?.attributes?.traders || [];
    return {
      value: list.map((t) => ({
        address: t.address || "",
        boughtUsd: num(t.total_buy_usd ?? t.bought_usd ?? t.total_bought_usd),
        soldUsd: num(t.total_sell_usd ?? t.sold_usd ?? t.total_sold_usd),
        realizedPnlUsd: num(t.realized_pnl_usd),
        unrealizedPnlUsd: num(t.unrealized_pnl_usd),
        remainingTokens: num(t.token_balance ?? t.remaining_balance),
      })),
      source: res.source,
      trace: res.trace,
    };
  } catch {
    return null;
  }
}

/** Pro/Analyst endpoint for one-call wallet balances. */
export async function getWalletBalancesCG(
  address: string
): Promise<Sourced<{ totalValueUsd: number; holdings: Array<{ mint: string; symbol: string; amount: number; valueUsd: number }> }> | null> {
  if (getCoinGeckoMode().tier !== "pro") return null;
  try {
    const endpoint = `/onchain/wallets/${address}/balances?networks=${SOLANA}`;
    const res = await runCachedSdk<any>(
      endpoint,
      45_000,
      "Fetch priced wallet holdings",
      (c) => c.onchain.wallets.balances.get(address, { networks: SOLANA })
    );
    const attrs = res.value?.data?.attributes;
    const rawList: any[] = Array.isArray(attrs?.balances)
      ? attrs.balances
      : Array.isArray(res.value?.data)
      ? res.value.data
      : [];
    const rows = rawList.map((item: any) => {
      const a = item.attributes || item;
      const amount = num(a.amount ?? a.balance);
      const priceUsd = num(a.price_usd);
      const valueUsd = num(a.value_usd ?? a.usd_value) || amount * priceUsd;
      return {
        mint: a.address || a.token_address || "",
        symbol: a.symbol || "",
        amount,
        valueUsd,
      };
    });
    const totalValueUsd = num(attrs?.total_value_usd) || rows.reduce((s, r) => s + r.valueUsd, 0);
    return { value: { totalValueUsd, holdings: rows }, source: res.source, trace: res.trace };
  } catch {
    return null;
  }
}

/** Pro/Analyst endpoint for wallet realized/unrealized PnL. */
export async function getWalletPnlCG(
  address: string
): Promise<Sourced<{ realizedPnlUsd: number | null; unrealizedPnlUsd: number | null }> | null> {
  if (getCoinGeckoMode().tier !== "pro") return null;
  try {
    const endpoint = `/onchain/wallets/${address}/pnl?networks=${SOLANA}`;
    const res = await runCachedSdk<any>(
      endpoint,
      60_000,
      "Fetch wallet realized & unrealized PnL",
      (c) => c.onchain.wallets.pnl.get(address, { networks: SOLANA })
    );
    const a = res.value?.data?.attributes || res.value?.data || {};
    return {
      value: {
        realizedPnlUsd: numOrNull(a.realized_pnl_usd ?? a.total_realized_pnl_usd),
        unrealizedPnlUsd: numOrNull(a.unrealized_pnl_usd ?? a.total_unrealized_pnl_usd),
      },
      source: res.source,
      trace: res.trace,
    };
  } catch {
    return null;
  }
}

/** Pro/Analyst endpoint for recent pool add/remove liquidity events. */
export async function getPoolLiquidityEvents(
  poolAddress: string
): Promise<Sourced<PoolLiquidityFlow> | null> {
  if (getCoinGeckoMode().tier !== "pro" || !poolAddress) return null;
  try {
    const endpoint = `/onchain/networks/${SOLANA}/pools/${poolAddress}/liquidity_events`;
    const res = await runCachedSdk<{ data?: JsonApiItem[] }>(
      endpoint,
      60_000,
      "Inspect recent add/remove LP events",
      (c) => c.onchain.networks.pools.liquidityEvents.get(poolAddress, { network: SOLANA, per_page: 25 })
    );
    const items = Array.isArray(res.value.data) ? res.value.data : [];
    const nowMs = Date.now();
    const dayAgoMs = nowMs - 86_400_000;
    const hourAgoMs = nowMs - 3_600_000;

    let adds24hUsd = 0;
    let removes24hUsd = 0;
    let removes60mUsd = 0;
    let addCount = 0;
    let removeCount = 0;
    let latestEventAt: string | null = null;

    for (const item of items) {
      const a = item.attributes || {};
      const ts = a.block_timestamp ? String(a.block_timestamp) : null;
      if (ts && (!latestEventAt || ts > latestEventAt)) latestEventAt = ts;
      const ms = ts ? Date.parse(ts) : NaN;
      const in24h = Number.isFinite(ms) ? ms >= dayAgoMs : true;
      const in60m = Number.isFinite(ms) && ms >= hourAgoMs;
      const usd = num(a.volume_in_usd);
      if (a.kind === "add") {
        if (in24h) {
          adds24hUsd += usd;
          addCount++;
        }
      } else if (a.kind === "remove") {
        if (in24h) {
          removes24hUsd += usd;
          removeCount++;
        }
        if (in60m) {
          removes60mUsd += usd;
        }
      }
    }

    return {
      value: {
        adds24hUsd: Math.round(adds24hUsd),
        removes24hUsd: Math.round(removes24hUsd),
        netFlow24hUsd: Math.round(adds24hUsd - removes24hUsd),
        removes60mUsd: Math.round(removes60mUsd),
        addCount,
        removeCount,
        latestEventAt,
      },
      source: res.source,
      trace: res.trace,
    };
  } catch {
    return null;
  }
}

/** Pro/Analyst endpoint for historical unique token holders chart. */
export async function getTokenHoldersChart(
  mint: string,
  days: "7" | "30" = "7"
): Promise<Sourced<HoldersTrend> | null> {
  if (getCoinGeckoMode().tier !== "pro" || !mint) return null;
  try {
    const endpoint = `/onchain/networks/${SOLANA}/tokens/${mint}/holders_chart?days=${days}`;
    const res = await runCachedSdk<{ data?: JsonApiItem }>(
      endpoint,
      300_000,
      `Inspect ${days}d token holder count trend`,
      (c) => c.onchain.networks.tokens.holdersChart.get(mint, { network: SOLANA, days })
    );
    const rawList: unknown[] = Array.isArray(res.value.data?.attributes?.token_holders_list)
      ? res.value.data.attributes.token_holders_list
      : [];
    const parsed = rawList
      .map((entry) => {
        if (!Array.isArray(entry) || entry.length < 2) return null;
        const tsRaw = entry[0];
        const ts = typeof tsRaw === "number" ? tsRaw : Date.parse(String(tsRaw));
        const count = num(entry[1]);
        if (!Number.isFinite(ts) || count <= 0) return null;
        return { ts, count };
      })
      .filter((p): p is { ts: number; count: number } => Boolean(p))
      .sort((a, b) => a.ts - b.ts);

    const startHolders = parsed[0]?.count ?? 0;
    const endHolders = parsed[parsed.length - 1]?.count ?? 0;
    const changePct =
      startHolders > 0
        ? Number((((endHolders - startHolders) / startHolders) * 100).toFixed(2))
        : 0;

    return {
      value: {
        startHolders,
        endHolders,
        changePct,
        points: parsed.length,
        days,
      },
      source: res.source,
      trace: res.trace,
    };
  } catch {
    return null;
  }
}

/** Pro/Analyst endpoint for querying an address's on-chain swaps (trustless breach audit). */
export async function getWalletTradesCG(
  address: string,
  mint?: string
): Promise<Sourced<WalletTradeRow[]> | null> {
  if (getCoinGeckoMode().tier !== "pro" || !address) return null;
  try {
    const endpoint = `/onchain/networks/${SOLANA}/wallets/${address}/trades${mint ? `?token=${mint}` : ""}`;
    const res = await runCachedSdk<{ data?: JsonApiItem[] }>(
      endpoint,
      45_000,
      "Audit on-chain wallet trades",
      (c) =>
        c.onchain.networks.wallets.trades.get(address, {
          network: SOLANA,
          token: mint || undefined,
          per_page: 25,
        })
    );
    const items = Array.isArray(res.value.data) ? res.value.data : [];
    const rows: WalletTradeRow[] = items.map((item) => {
      const a = item.attributes || {};
      return {
        kind: String(a.kind || ""),
        blockTimestamp: String(a.block_timestamp || ""),
        volumeUsd: num(a.volume_in_usd),
        txHash: String(a.tx_hash || ""),
        poolAddress: String(a.pool_address || ""),
        poolDex: String(a.pool_dex || ""),
        fromTokenAddress: String(a.from_token_address || ""),
        toTokenAddress: String(a.to_token_address || ""),
      };
    });
    return { value: rows, source: res.source, trace: res.trace };
  } catch {
    return null;
  }
}

export type OhlcvTimeframe = "minute" | "hour" | "day";

/** Pool OHLCV, returned oldest -> newest. */
export async function getPoolOhlcv(
  poolAddress: string,
  timeframe: OhlcvTimeframe,
  opts: { aggregate?: number; limit?: number; beforeTimestamp?: number; token?: "base" | "quote" } = {}
): Promise<Sourced<OhlcvBar[]>> {
  const endpoint = `/onchain/networks/${SOLANA}/pools/${poolAddress}/ohlcv/${timeframe}`;
  const res = await runCachedSdk<{ data?: JsonApiItem }>(
    `${endpoint}?agg=${opts.aggregate ?? ""}&lim=${opts.limit ?? 100}&before=${opts.beforeTimestamp ?? ""}`,
    timeframe === "minute" ? 45_000 : 120_000,
    `Fetch ${timeframe} OHLCV candles`,
    (c, tier) =>
      tier === "pro"
        ? c.onchain.networks.pools.ohlcv.getTimeframe(timeframe, {
            network: SOLANA,
            pool_address: poolAddress,
            aggregate: opts.aggregate ? String(opts.aggregate) : undefined,
            limit: opts.limit ?? 100,
            before_timestamp: opts.beforeTimestamp,
            currency: "usd",
            token: opts.token ?? "base",
          })
        : c.get(`/networks/${SOLANA}/pools/${poolAddress}/ohlcv/${timeframe}`, {
            query: {
              aggregate: opts.aggregate,
              limit: opts.limit ?? 100,
              before_timestamp: opts.beforeTimestamp,
              currency: "usd",
              token: opts.token ?? "base",
            },
          })
  );
  const list: number[][] = res.value.data?.attributes?.ohlcv_list || [];
  const bars = list
    .map((r) => ({ t: num(r[0]), o: num(r[1]), h: num(r[2]), l: num(r[3]), c: num(r[4]), v: num(r[5]) }))
    .sort((a, b) => a.t - b.t);
  return { value: bars, source: res.source, trace: res.trace };
}

export async function getTrendingSolanaPools(): Promise<
  Sourced<{ pools: PoolSnapshot[]; tokens: Record<string, TokenRef> }>
> {
  const endpoint = `/onchain/networks/${SOLANA}/trending_pools?duration=24h`;
  const res = await runCachedSdk<{ data?: JsonApiItem[]; included?: JsonApiItem[] }>(
    endpoint,
    180_000,
    "Fetch trending Solana pools",
    (c, tier) =>
      tier === "pro"
        ? c.onchain.networks.trendingPools.getNetwork(SOLANA, {
            include: "base_token,quote_token,dex",
            duration: "24h",
          })
        : c.get(`/networks/${SOLANA}/trending_pools`, {
            query: { include: "base_token,quote_token,dex", duration: "24h" },
          })
  );
  return {
    value: { pools: (res.value.data || []).map(parsePool), tokens: parseIncludedTokens(res.value.included) },
    source: res.source,
    trace: res.trace,
  };
}

export async function getNewSolanaPools(): Promise<
  Sourced<{ pools: PoolSnapshot[]; tokens: Record<string, TokenRef> }>
> {
  const endpoint = `/onchain/networks/${SOLANA}/new_pools`;
  const res = await runCachedSdk<{ data?: JsonApiItem[]; included?: JsonApiItem[] }>(
    endpoint,
    90_000,
    "Fetch newly launched Solana pools",
    (c, tier) =>
      tier === "pro"
        ? c.onchain.networks.newPools.getNetwork(SOLANA, { include: "base_token,quote_token,dex" })
        : c.get(`/networks/${SOLANA}/new_pools`, { query: { include: "base_token,quote_token,dex" } })
  );
  return {
    value: { pools: (res.value.data || []).map(parsePool), tokens: parseIncludedTokens(res.value.included) },
    source: res.source,
    trace: res.trace,
  };
}

export async function getMegafilterPools(opts: {
  minLiquidityUsd?: number;
  sort?: "h24_volume_usd_desc" | "h24_trending" | "h6_trending" | "reserve_in_usd_desc";
} = {}): Promise<Sourced<{ pools: PoolSnapshot[]; tokens: Record<string, TokenRef> }> | null> {
  if (getCoinGeckoMode().tier !== "pro") return null;
  try {
    const endpoint = `/onchain/pools/megafilter?networks=${SOLANA}&reserve_in_usd_min=${opts.minLiquidityUsd ?? ""}`;
    const res = await runCachedSdk<{ data?: JsonApiItem[]; included?: JsonApiItem[] }>(
      endpoint,
      120_000,
      "Megafilter Solana DEX pools",
      (c) =>
        c.onchain.pools.megafilter.get({
          networks: SOLANA,
          include: "base_token,quote_token,dex",
          reserve_in_usd_min: opts.minLiquidityUsd,
          sort: opts.sort || "h24_volume_usd_desc",
        })
    );
    return {
      value: { pools: (res.value.data || []).map(parsePool), tokens: parseIncludedTokens(res.value.included) },
      source: res.source,
      trace: res.trace,
    };
  } catch {
    return null;
  }
}

/** Batch token prices on Solana (up to 30 mints per call). */
export async function getSolanaTokenPrices(mints: string[]): Promise<Sourced<Record<string, number>>> {
  const unique = Array.from(new Set(mints)).slice(0, 30);
  if (unique.length === 0) {
    const now = new Date().toISOString();
    return {
      value: {},
      source: { provider: "coingecko", endpoint: "(none)", fetchedAt: now },
      trace: {
        provider: "coingecko",
        endpoint: "(none)",
        tier: "geckoterminal-free",
        fetchedAt: now,
        status: "cached",
        durationMs: 0,
        summary: "No mints requested",
      },
    };
  }
  const joined = unique.join(",");
  const endpoint = `/onchain/simple/networks/${SOLANA}/token_price/${joined}`;
  const res = await runCachedSdk<{ data?: JsonApiItem }>(
    endpoint,
    45_000,
    `Batch price ${unique.length} Solana tokens`,
    (c, tier) =>
      tier === "pro"
        ? c.onchain.simple.networks.tokenPrice.getAddresses(joined, { network: SOLANA })
        : c.get(`/simple/networks/${SOLANA}/token_price/${joined}`)
  );
  const prices: Record<string, string> = res.value.data?.attributes?.token_prices || {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(prices)) out[k] = num(v);
  return { value: out, source: res.source, trace: res.trace };
}

/**
 * News & Coin Insights for Dispute Replay (uses Pro /news when available;
 * gracefully returns [] on free/demo tier).
 */
export async function getCoinNewsAndInsights(coinId: string | null): Promise<{
  items: NewsContextItem[];
  trace?: ApiTrace;
}> {
  if (getCoinGeckoMode().tier !== "pro") return { items: [] };
  try {
    const res = await runCachedSdk<any>(
      "/news?page=1",
      300_000,
      `Fetch CoinGecko news context${coinId ? ` for ${coinId}` : ""}`,
      (c) => c.news.get({ page: 1 })
    );
    const list = Array.isArray(res.value)
      ? res.value
      : Array.isArray(res.value?.data)
      ? res.value.data
      : [];
    const needle = (coinId || "").toLowerCase().replace(/-/g, " ");
    const filtered = needle
      ? list.filter((n: any) => {
          const related = Array.isArray(n.related_coin_ids) ? n.related_coin_ids.join(" ") : "";
          return `${n.title || ""} ${n.description || ""} ${related}`
            .toLowerCase()
            .includes(needle.split(" ")[0]);
        })
      : list;
    const picked = (filtered.length > 0 ? filtered : list).slice(0, 4).map((n: any) => ({
      title: String(n.title || "Market update"),
      url: String(n.url || "https://www.coingecko.com/en/news"),
      publishedAt: n.posted_at
        ? new Date(n.posted_at).toISOString()
        : n.updated_at
        ? new Date(n.updated_at * 1000).toISOString()
        : new Date().toISOString(),
      source: String(n.source_name || n.news_site || "CoinGecko News"),
    }));
    return { items: picked, trace: res.trace };
  } catch {
    return { items: [] };
  }
}
