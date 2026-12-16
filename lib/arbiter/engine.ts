/**
 * Versal Deterministic Pre-Trade Arbiter Engine (server-only).
 *
 * Architecture rule:
 *  - ALL verdicts (APPROVE / CAUTION / VETO) come strictly from deterministic
 *    code in `evaluateRules()`.
 *  - The LLM (OpenRouter) only writes a clear plain-English explanation from
 *    the verified facts; it can never override or alter a verdict.
 */
import "server-only";
import {
  detectSolanaRwa,
  getCoinGeckoMode,
  getCoinNewsAndInsights,
  getPoolLiquidityEvents,
  getPoolOhlcv,
  getToken,
  getTokenHoldersChart,
  getTokenPools,
  getTokenSecurity,
  getTopHolders,
  getTopTraders,
  searchSolanaPools,
  type HolderRow,
  type HoldersTrend,
  type OhlcvBar,
  type PoolLiquidityFlow,
  type PoolSnapshot,
  type TokenSecurity,
  type TokenSnapshot,
  type TopTraderRow,
} from "@/lib/server/coingecko";
import {
  getCurrentSlot,
  getMintAuditRpc,
  getWalletSnapshot,
  isLikelySolanaAddress,
  rpcLabel,
  type WalletSnapshot,
} from "@/lib/server/solana";
import { recall, remember } from "@/lib/server/memory";
import { chat } from "@/lib/server/llm";
import { appendReceipt, saveMem0Decision } from "@/lib/arbiter/receipts";
import { formatUsd, shortAddress } from "@/lib/utils";
import {
  DEFAULT_MANDATE,
  type ApiTrace,
  type AssetTier,
  type Mandate,
  type MarketSnapshot,
  type MemoryCitation,
  type PriceStructureMetrics,
  type Receipt,
  type ResolvedToken,
  type RuleResult,
  type SafetyScoreBreakdown,
  type SourceRef,
  type TradeIntent,
  type Verdict,
} from "@/lib/arbiter/types";

const LP_LABEL_KEYWORDS = [
  "raydium",
  "orca",
  "meteora",
  "pump",
  "pool",
  "liquidity",
  "amm",
  "vault",
  "lp",
  "burn",
  "111111111111",
];

const PROTOCOL_VAULT_KEYWORDS = [
  "treasury",
  "dao",
  "staking",
  "stake",
  "foundation",
  "vesting",
  "escrow",
  "binance",
  "coinbase",
  "okx",
  "bybit",
  "kraken",
  "upbit",
  "kucoin",
  "gate",
  "mexc",
  "jupiter",
  "jup",
  "wormhole",
  "bridge",
  "custody",
  "reserve",
  "multisig",
  "timelock",
  "lock",
];

function isExcludedHolderAddress(
  address: string,
  label: string | null,
  knownPoolAddresses: Set<string>,
  includeProtocolVaults: boolean
): boolean {
  if (knownPoolAddresses.has(address)) return true;
  if (address === "11111111111111111111111111111111") return true;
  if (!label) return false;
  const low = label.toLowerCase();
  if (LP_LABEL_KEYWORDS.some((kw) => low.includes(kw))) return true;
  if (includeProtocolVaults && PROTOCOL_VAULT_KEYWORDS.some((kw) => low.includes(kw))) {
    return true;
  }
  return false;
}

function classifyAssetTier(params: {
  isRwa: boolean;
  coingeckoCoinId: string | null;
  totalLiquidityUsd: number;
  reserveUsd: number;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  holdersCount: number | null;
  gtScore: number | null;
  ageHours: number | null;
  isHoneypot: boolean | null;
}): { tier: AssetTier; label: string } {
  if (params.isRwa) {
    return { tier: "rwa", label: "Tokenized RWA" };
  }
  const valuation = params.marketCapUsd ?? params.fdvUsd ?? 0;
  const matureEnough =
    params.ageHours === null || params.ageHours >= 720 || params.totalLiquidityUsd >= 2_500_000;
  const deepLiquidity =
    params.totalLiquidityUsd >= 1_000_000 ||
    (params.reserveUsd >= 500_000 && valuation >= 50_000_000);
  const broadBase =
    (params.holdersCount !== null && params.holdersCount >= 10_000) ||
    (params.gtScore !== null && params.gtScore >= 70);

  if (
    params.coingeckoCoinId &&
    params.isHoneypot !== true &&
    matureEnough &&
    deepLiquidity &&
    broadBase
  ) {
    return { tier: "established", label: "Established Utility" };
  }
  return { tier: "long-tail", label: "Long-Tail / Memecoin" };
}

function computePriceStructure(bars: OhlcvBar[] | null | undefined): PriceStructureMetrics | null {
  if (!bars || bars.length < 4) return null;
  const recent24 = bars.slice(-24);
  let maxHigh = 0;
  let worstCandle: number | null = null;
  for (const b of recent24) {
    if (b.h > maxHigh) maxHigh = b.h;
    if (b.o > 0) {
      const pct = ((b.c - b.o) / b.o) * 100;
      if (worstCandle === null || pct < worstCandle) worstCandle = pct;
    }
  }
  const lastClose = recent24[recent24.length - 1]?.c ?? 0;
  const drawdown24hPct =
    maxHigh > 0 && lastClose > 0 ? +Math.max(0, (1 - lastClose / maxHigh) * 100).toFixed(1) : null;

  let volumeCollapseRatio: number | null = null;
  if (bars.length >= 24) {
    const recent12 = bars.slice(-12);
    const prev12 = bars.slice(-24, -12);
    const avgRecent = recent12.reduce((s, b) => s + b.v, 0) / recent12.length;
    const avgPrev = prev12.reduce((s, b) => s + b.v, 0) / prev12.length;
    if (avgPrev > 0) {
      volumeCollapseRatio = +(avgRecent / avgPrev).toFixed(2);
    }
  }

  return {
    candlesCount: bars.length,
    drawdown24hPct,
    worstCandlePct: worstCandle !== null ? +worstCandle.toFixed(1) : null,
    volumeCollapseRatio,
  };
}

export interface TokenResolution {
  resolved: ResolvedToken | null;
  tokenSnap: TokenSnapshot | null;
  pools: PoolSnapshot[];
  security: TokenSecurity | null;
  sources: SourceRef[];
  traces: ApiTrace[];
}

/**
 * Resolves a ticker, name, or Solana mint address to canonical token metadata,
 * pools, lookalikes (for copycat detection), and RWA classification.
 */
export async function resolveSolanaToken(inputRaw: string): Promise<TokenResolution> {
  const input = inputRaw.trim();
  const sources: SourceRef[] = [];
  const traces: ApiTrace[] = [];

  if (!input) {
    return { resolved: null, tokenSnap: null, pools: [], security: null, sources, traces };
  }

  let mint = "";
  let tokenSnap: TokenSnapshot | null = null;
  let pools: PoolSnapshot[] = [];
  let method: "mint" | "search" = "search";
  const lookalikes: ResolvedToken["lookalikes"] = [];

  if (isLikelySolanaAddress(input)) {
    method = "mint";
    mint = input;
    const [tokRes, poolsRes] = await Promise.all([
      getToken(mint).catch(() => null),
      getTokenPools(mint).catch(() => null),
    ]);
    if (tokRes) {
      tokenSnap = tokRes.value;
      sources.push(tokRes.source);
      traces.push(tokRes.trace);
    }
    if (poolsRes) {
      pools = poolsRes.value;
      sources.push(poolsRes.source);
      traces.push(poolsRes.trace);
    }
    // Check if this mint is a copycat of a more liquid token sharing the same symbol
    const sym = tokenSnap?.symbol?.trim();
    if (sym && sym.length <= 12) {
      const searchRes = await searchSolanaPools(sym).catch(() => null);
      if (searchRes) {
        sources.push(searchRes.source);
        traces.push(searchRes.trace);
        const byMint = new Map<string, { mint: string; symbol: string; name: string; liquidityUsd: number }>();
        for (const p of searchRes.value.pools) {
          const ref = searchRes.value.tokens[p.baseMint];
          if (!ref) continue;
          const prev = byMint.get(p.baseMint);
          const liq = (prev?.liquidityUsd || 0) + p.reserveUsd;
          byMint.set(p.baseMint, {
            mint: p.baseMint,
            symbol: ref.symbol,
            name: ref.name,
            liquidityUsd: liq,
          });
        }
        for (const item of byMint.values()) {
          if (item.mint !== mint && item.symbol.toLowerCase() === sym.toLowerCase()) {
            lookalikes.push(item);
          }
        }
        lookalikes.sort((a, b) => b.liquidityUsd - a.liquidityUsd);
      }
    }
  } else {
    const searchRes = await searchSolanaPools(input).catch(() => null);
    if (!searchRes || searchRes.value.pools.length === 0) {
      if (searchRes) {
        sources.push(searchRes.source);
        traces.push(searchRes.trace);
      }
      return { resolved: null, tokenSnap: null, pools: [], security: null, sources, traces };
    }
    sources.push(searchRes.source);
    traces.push(searchRes.trace);

    const byMint = new Map<
      string,
      { mint: string; symbol: string; name: string; cgId: string | null; liquidityUsd: number; bestPool: PoolSnapshot }
    >();
    const qLower = input.toLowerCase();

    for (const p of searchRes.value.pools) {
      const ref = searchRes.value.tokens[p.baseMint];
      const sym = ref?.symbol || p.name.split("/")[0]?.trim() || "";
      const name = ref?.name || sym;
      const cgId = ref?.coingeckoCoinId || null;
      const cur = byMint.get(p.baseMint);
      if (!cur) {
        byMint.set(p.baseMint, {
          mint: p.baseMint,
          symbol: sym,
          name,
          cgId,
          liquidityUsd: p.reserveUsd,
          bestPool: p,
        });
      } else {
        cur.liquidityUsd += p.reserveUsd;
        if (p.reserveUsd > cur.bestPool.reserveUsd) cur.bestPool = p;
      }
    }

    const candidates = Array.from(byMint.values()).sort((a, b) => {
      const aExact = a.symbol.toLowerCase() === qLower ? 1 : 0;
      const bExact = b.symbol.toLowerCase() === qLower ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      const aCg = a.cgId ? 1 : 0;
      const bCg = b.cgId ? 1 : 0;
      if (aCg !== bCg && Math.max(a.liquidityUsd, b.liquidityUsd) > 100_000) {
        if (a.liquidityUsd > 50_000 && b.liquidityUsd > 50_000) return bCg - aCg;
      }
      return b.liquidityUsd - a.liquidityUsd;
    });

    const chosen = candidates[0];
    if (!chosen) {
      return { resolved: null, tokenSnap: null, pools: [], security: null, sources, traces };
    }
    mint = chosen.mint;
    for (const c of candidates.slice(1, 5)) {
      lookalikes.push({ mint: c.mint, symbol: c.symbol, name: c.name, liquidityUsd: c.liquidityUsd });
    }

    const [tokRes, poolsRes] = await Promise.all([
      getToken(mint).catch(() => null),
      getTokenPools(mint).catch(() => null),
    ]);
    if (tokRes) {
      tokenSnap = tokRes.value;
      sources.push(tokRes.source);
      traces.push(tokRes.trace);
    }
    pools = poolsRes ? poolsRes.value : [chosen.bestPool];
    if (poolsRes) {
      sources.push(poolsRes.source);
      traces.push(poolsRes.trace);
    }
  }

  const secRes = await getTokenSecurity(mint).catch(() => null);
  const security = secRes ? secRes.value : null;
  if (secRes) {
    sources.push(secRes.source);
    traces.push(secRes.trace);
  }

  const symbol = tokenSnap?.symbol || security?.categories?.[0] || input.toUpperCase();
  const name = tokenSnap?.name || symbol;
  const cgCoinId = tokenSnap?.coingeckoCoinId || security?.coingeckoCoinId || null;
  const categories = security?.categories || [];
  const rwa = await detectSolanaRwa(symbol, categories, cgCoinId);

  const resolved: ResolvedToken = {
    mint,
    symbol,
    name,
    coingeckoCoinId: cgCoinId,
    imageUrl: tokenSnap?.imageUrl || security?.imageUrl || null,
    input,
    method,
    isRwa: rwa.isRwa,
    rwaLabel: rwa.rwaLabel,
    categories,
    lookalikes,
  };

  return { resolved, tokenSnap, pools, security, sources, traces };
}

export interface EvaluateInput {
  intent: TradeIntent;
  mandate: Mandate;
  resolved: ResolvedToken;
  tokenSnap: TokenSnapshot | null;
  bestPool: PoolSnapshot | null;
  allPools: PoolSnapshot[];
  security: TokenSecurity | null;
  topHolders: HolderRow[] | null;
  topTraders: TopTraderRow[] | null;
  rpcAudit: {
    mintAuthority: "yes" | "no" | null;
    freezeAuthority: "yes" | "no" | null;
    largestAccounts: Array<{ address: string; uiAmount: number; percentage: number }>;
  } | null;
  wallet: WalletSnapshot | null;
  liquidityFlow?: PoolLiquidityFlow | null;
  holdersTrend?: HoldersTrend | null;
  ohlcvBars?: OhlcvBar[] | null;
  memories: MemoryCitation[];
  sources: {
    token: SourceRef[];
    pool: SourceRef[];
    security: SourceRef[];
    holders: SourceRef[];
    traders: SourceRef[];
    wallet: SourceRef[];
    liquidityEvents?: SourceRef[];
    holdersChart?: SourceRef[];
    ohlcv?: SourceRef[];
  };
}

/**
 * Pure deterministic policy evaluation (R1–R13) with 3-tier asset awareness
 * (RWA / Established Utility / Long-Tail & Memecoin) and GMGN-inspired
 * CoinGecko Pro due-diligence checks + 0-100 composite safety score.
 */
export function evaluateRules(input: EvaluateInput): {
  rules: RuleResult[];
  snapshot: MarketSnapshot;
  verdict: Verdict;
  reasons: string[];
  assetTier: AssetTier;
  assetTierLabel: string;
} {
  const {
    intent,
    mandate,
    resolved,
    tokenSnap,
    bestPool,
    allPools,
    security,
    topHolders,
    topTraders,
    rpcAudit,
    wallet,
    liquidityFlow,
    holdersTrend,
    ohlcvBars,
    memories,
    sources,
  } = input;

  const priceUsd = tokenSnap?.priceUsd ?? bestPool?.baseTokenPriceUsd ?? null;
  const reserveUsd = bestPool?.reserveUsd ?? tokenSnap?.totalReserveUsd ?? 0;
  const totalLiquidityUsd =
    allPools.reduce((s, p) => s + p.reserveUsd, 0) || tokenSnap?.totalReserveUsd || reserveUsd;
  const volume24hUsd = bestPool?.volume24hUsd ?? tokenSnap?.volume24hUsd ?? 0;
  const marketCapUsd = tokenSnap?.marketCapUsd ?? bestPool?.marketCapUsd ?? null;
  const fdvUsd = tokenSnap?.fdvUsd ?? bestPool?.fdvUsd ?? null;
  const holdersCount = security?.holdersCount ?? null;
  const ageHours =
    bestPool?.createdAt ? +((Date.now() - new Date(bestPool.createdAt).getTime()) / 3_600_000).toFixed(1) : null;

  // Constant-product slippage estimate: Δp ≈ Δx / (R + Δx)
  const estSlippagePct =
    reserveUsd > 0 && intent.sizeUsd > 0 ? +((intent.sizeUsd / (reserveUsd + intent.sizeUsd)) * 100).toFixed(2) : null;

  // Authorities: CoinGecko info first, Solana RPC fallback
  const mintAuthority = security?.mintAuthority ?? rpcAudit?.mintAuthority ?? null;
  const freezeAuthority = security?.freezeAuthority ?? rpcAudit?.freezeAuthority ?? null;
  const isHoneypot = security?.isHoneypot ?? null;
  const devHoldingPct = security?.developerHoldingPct ?? null;

  // Auto-classify asset tier strictly from live CoinGecko signals (zero hardcoded allowlists)
  const { tier: assetTier, label: assetTierLabel } = classifyAssetTier({
    isRwa: resolved.isRwa,
    coingeckoCoinId: resolved.coingeckoCoinId,
    totalLiquidityUsd,
    reserveUsd,
    marketCapUsd,
    fdvUsd,
    holdersCount,
    gtScore: security?.gtScore ?? null,
    ageHours,
    isHoneypot,
  });
  const isEstablishedOrRwa = assetTier === "established" || assetTier === "rwa";

  // LP-adjusted top-10 holder concentration (also excludes DAO/CEX/protocol vaults on established assets)
  const knownPools = new Set(allPools.map((p) => p.address));
  if (bestPool) knownPools.add(bestPool.address);

  let rawTop10Pct: number | null = security?.top10Pct ?? null;
  let lpAdjustedTop10Pct: number | null = null;
  let excludedLpHolders = 0;

  if (topHolders && topHolders.length > 0) {
    rawTop10Pct = +topHolders.slice(0, 10).reduce((s, h) => s + h.percentage, 0).toFixed(2);
    const nonLp = topHolders.filter((h) => {
      const excluded = isExcludedHolderAddress(h.address, h.label, knownPools, isEstablishedOrRwa);
      if (excluded) excludedLpHolders++;
      return !excluded;
    });
    lpAdjustedTop10Pct = +nonLp.slice(0, 10).reduce((s, h) => s + h.percentage, 0).toFixed(2);
  } else if (rpcAudit && rpcAudit.largestAccounts.length > 0) {
    rawTop10Pct = +rpcAudit.largestAccounts.slice(0, 10).reduce((s, h) => s + h.percentage, 0).toFixed(2);
    const nonLp = rpcAudit.largestAccounts.filter((h) => {
      const excluded = knownPools.has(h.address);
      if (excluded) excludedLpHolders++;
      return !excluded;
    });
    lpAdjustedTop10Pct = +nonLp.slice(0, 10).reduce((s, h) => s + h.percentage, 0).toFixed(2);
  } else if (rawTop10Pct !== null) {
    lpAdjustedTop10Pct = rawTop10Pct;
  }

  // Smart money summary from CoinGecko top_traders
  let smartMoney: MarketSnapshot["smartMoney"] = null;
  if (topTraders && topTraders.length > 0) {
    const profitable = topTraders.filter((t) => t.realizedPnlUsd + t.unrealizedPnlUsd > 0);
    const exited = topTraders.filter((t) => t.soldUsd > 0 && t.remainingTokens <= 0);
    const exitedPct = Math.round((exited.length / topTraders.length) * 100);
    smartMoney = {
      topTradersCount: topTraders.length,
      profitableTraders: profitable.length,
      exitedPct,
      status: exitedPct >= 80 ? "exited" : exitedPct <= 35 ? "accumulating" : "mixed",
    };
  } else {
    smartMoney = {
      topTradersCount: 0,
      profitableTraders: 0,
      exitedPct: null,
      status: "unavailable",
    };
  }

  // GMGN Step 5 price structure from live CoinGecko 48h OHLCV
  const priceStructure = computePriceStructure(ohlcvBars);

  const rules: RuleResult[] = [];

  // R1: Token Identity & Copycat Check
  const dominantLookalike = resolved.lookalikes.find(
    (l) => l.liquidityUsd > Math.max(reserveUsd * 3, 150_000) && (!resolved.coingeckoCoinId || reserveUsd < 50_000)
  );
  if (dominantLookalike) {
    rules.push({
      id: "R1",
      name: "Canonical Mint Check",
      status: "fail",
      observed: `${shortAddress(resolved.mint)} (${formatUsd(reserveUsd, { compact: true })})`,
      threshold: "Must not be a low-liquidity copycat",
      detail: `Possible copycat of ${dominantLookalike.symbol} (${shortAddress(dominantLookalike.mint)} has ${formatUsd(dominantLookalike.liquidityUsd, { compact: true })} liquidity).`,
      sources: sources.token,
    });
  } else {
    rules.push({
      id: "R1",
      name: "Canonical Mint Check",
      status: "pass",
      observed: `${resolved.symbol} · ${assetTierLabel}`,
      threshold: "No higher-liquidity lookalike conflict",
      detail: resolved.isRwa
        ? `Resolved as ${resolved.rwaLabel || "Tokenized RWA"} on Solana.`
        : `Resolved ${resolved.symbol} cleanly as ${assetTierLabel} (${resolved.lookalikes.length} smaller lookalike(s) ignored).`,
      sources: sources.token,
    });
  }

  // R2: Pool Liquidity Depth (multi-pool aware + configurable mandate minimum)
  const evaluatedLiquidityUsd = isEstablishedOrRwa ? totalLiquidityUsd : reserveUsd;
  const multiPoolMitigated =
    !isEstablishedOrRwa &&
    reserveUsd < mandate.minLiquidityUsd &&
    totalLiquidityUsd >= mandate.minLiquidityUsd &&
    volume24hUsd >= reserveUsd * 10;

  const r2Status =
    evaluatedLiquidityUsd < mandate.minLiquidityUsd
      ? multiPoolMitigated
        ? "warn"
        : "fail"
      : evaluatedLiquidityUsd < mandate.warnLiquidityUsd
      ? "warn"
      : "pass";

  rules.push({
    id: "R2",
    name: "Pool Liquidity Depth",
    status: r2Status,
    observed: isEstablishedOrRwa
      ? `${formatUsd(totalLiquidityUsd, { compact: true })} total`
      : formatUsd(reserveUsd, { compact: true }),
    threshold: `>= ${formatUsd(mandate.minLiquidityUsd, { compact: true })} mandate min (warn < ${formatUsd(mandate.warnLiquidityUsd, { compact: true })})`,
    detail:
      r2Status === "fail"
        ? `Primary pool liquidity (${formatUsd(reserveUsd, { compact: true })}) is below this agent's configurable mandate minimum (${formatUsd(mandate.minLiquidityUsd, { compact: true })}).`
        : multiPoolMitigated
        ? `Primary pool holds ${formatUsd(reserveUsd, { compact: true })}, but ${formatUsd(totalLiquidityUsd, { compact: true })} is active across ${allPools.length} pools with ${formatUsd(volume24hUsd, { compact: true })} 24h volume.`
        : isEstablishedOrRwa
        ? `Multi-pool liquidity is ${formatUsd(totalLiquidityUsd, { compact: true })} across ${allPools.length} pool(s) (primary ${bestPool?.dex || "Solana DEX"}: ${formatUsd(reserveUsd, { compact: true })}).`
        : `Primary pool (${bestPool?.dex || "Solana DEX"}) holds ${formatUsd(reserveUsd, { compact: true })} across ${allPools.length} pool(s).`,
    sources: sources.pool,
  });

  // R3: Estimated Slippage
  rules.push({
    id: "R3",
    name: "Slippage Estimate",
    status:
      estSlippagePct === null
        ? "fail"
        : estSlippagePct > mandate.maxSlippagePct
        ? "fail"
        : estSlippagePct > mandate.warnSlippagePct
        ? "warn"
        : "pass",
    observed: estSlippagePct !== null ? `~${estSlippagePct}% (estimate)` : "No reserve",
    threshold: `<= ${mandate.warnSlippagePct}% warn / <= ${mandate.maxSlippagePct}% max`,
    detail:
      estSlippagePct !== null
        ? `Constant-product estimate for ${formatUsd(intent.sizeUsd)} vs ${formatUsd(reserveUsd, { compact: true })} pool reserve. CLMM/DLMM pools may differ.`
        : "Cannot estimate slippage without pool reserves.",
    sources: sources.pool,
  });

  // R4: Mint Authority (RWA-aware)
  if (resolved.isRwa) {
    rules.push({
      id: "R4",
      name: "Mint Authority (RWA-Aware)",
      status: "pass",
      observed: mintAuthority === "yes" ? "Issuer-controlled (RWA)" : mintAuthority || "unknown",
      threshold: "Regulated RWA exemption",
      detail: `${resolved.rwaLabel || "Tokenized RWA"} issuers retain mint authority for regulated share creation/redemption.`,
      sources: sources.security,
    });
  } else {
    rules.push({
      id: "R4",
      name: "Mint Authority",
      status:
        mintAuthority === null ? "skip" : mintAuthority === "yes" && mandate.cautionMintAuthority ? "warn" : "pass",
      observed: mintAuthority === "yes" ? "Active (can mint)" : mintAuthority === "no" ? "Revoked" : "Unknown",
      threshold: "Revoked",
      detail:
        mintAuthority === "yes"
          ? "Token mint authority is still active — supply can be inflated."
          : mintAuthority === "no"
          ? "Mint authority is permanently revoked."
          : "Mint authority field unavailable.",
      sources: sources.security,
    });
  }

  // R5: Freeze Authority & Honeypot (RWA-aware)
  if (isHoneypot === true) {
    rules.push({
      id: "R5",
      name: "Freeze / Honeypot Check",
      status: "fail",
      observed: "Honeypot flagged",
      threshold: "Not honeypot & freeze revoked",
      detail: "CoinGecko security attributes flagged this token as a honeypot.",
      sources: sources.security,
    });
  } else if (resolved.isRwa) {
    rules.push({
      id: "R5",
      name: "Freeze Authority (RWA-Aware)",
      status: "pass",
      observed: freezeAuthority === "yes" ? "Compliance-controlled (RWA)" : freezeAuthority || "unknown",
      threshold: "Regulated RWA exemption",
      detail: `Regulated tokenized asset (${resolved.rwaLabel || "RWA"}) — compliance freeze control is expected.`,
      sources: sources.security,
    });
  } else {
    rules.push({
      id: "R5",
      name: "Freeze Authority & Honeypot",
      status:
        freezeAuthority === null
          ? "skip"
          : freezeAuthority === "yes" && mandate.vetoFreezeAuthority
          ? "fail"
          : "pass",
      observed: freezeAuthority === "yes" ? "Active (can freeze wallets)" : freezeAuthority === "no" ? "Revoked" : "Unknown",
      threshold: "Revoked",
      detail:
        freezeAuthority === "yes"
          ? "Active freeze authority allows the deployer to lock holder token accounts."
          : freezeAuthority === "no"
          ? "Freeze authority revoked; no honeypot detected."
          : "Freeze authority unavailable.",
      sources: sources.security,
    });
  }

  // R6: Pool Age
  rules.push({
    id: "R6",
    name: "Pool Age",
    status: ageHours === null ? "skip" : ageHours < mandate.minPoolAgeHours ? "warn" : "pass",
    observed: ageHours !== null ? (ageHours >= 48 ? `${Math.round(ageHours / 24)}d` : `${ageHours}h`) : "Unknown",
    threshold: `>= ${mandate.minPoolAgeHours}h`,
    detail:
      ageHours !== null && ageHours < mandate.minPoolAgeHours
        ? `Fresh pool (${ageHours}h old) carries elevated early-launch volatility.`
        : ageHours !== null
        ? `Pool has traded for ${ageHours >= 48 ? `${Math.round(ageHours / 24)} days` : `${ageHours} hours`}.`
        : "Pool creation timestamp unavailable.",
    sources: sources.pool,
  });

  // R7: Holder Structure & Shell-Token Guard (GMGN-upgraded + tier-aware)
  const effectiveValuationUsd = marketCapUsd ?? fdvUsd ?? 0;
  const isShellToken =
    assetTier === "long-tail" &&
    effectiveValuationUsd >= 1_000_000 &&
    holdersCount !== null &&
    holdersCount > 0 &&
    holdersCount < 100;
  const isLowHolders =
    assetTier === "long-tail" &&
    holdersCount !== null &&
    holdersCount > 0 &&
    holdersCount < 200;
  const effectiveMaxTop10Pct = isEstablishedOrRwa
    ? Math.max(mandate.maxTop10HolderPct, 65)
    : mandate.maxTop10HolderPct;
  const devThresholdPct = assetTier === "long-tail" ? 5 : 15;
  const devTooHigh = devHoldingPct !== null && devHoldingPct > devThresholdPct;

  const holderStatus = isShellToken
    ? "fail"
    : lpAdjustedTop10Pct === null && holdersCount === null
    ? "skip"
    : isLowHolders ||
      (lpAdjustedTop10Pct !== null && lpAdjustedTop10Pct > effectiveMaxTop10Pct) ||
      devTooHigh
    ? "warn"
    : "pass";

  rules.push({
    id: "R7",
    name: "Holder Structure & Shell Guard",
    status: holderStatus,
    observed: isShellToken
      ? `${holdersCount} holders / ${formatUsd(effectiveValuationUsd, { compact: true })} cap`
      : lpAdjustedTop10Pct !== null
      ? `${lpAdjustedTop10Pct}% top-10${holdersCount ? ` · ${holdersCount.toLocaleString()} holders` : ""}`
      : holdersCount !== null
      ? `${holdersCount.toLocaleString()} holders`
      : "Unavailable",
    threshold: isEstablishedOrRwa
      ? `<= ${effectiveMaxTop10Pct}% (LP/vault excl.)`
      : `<= ${effectiveMaxTop10Pct}% · >= 200 holders · dev <= 5%`,
    detail: isShellToken
      ? `Shell token detected: ${formatUsd(effectiveValuationUsd, { compact: true })} valuation supported by only ${holdersCount} holder wallets (< 100 hard floor).`
      : isLowHolders
      ? `Thin holder distribution (${holdersCount} unique holders < 200 minimum for long-tail tokens).`
      : lpAdjustedTop10Pct !== null
      ? `Adjusted top-10 concentration is ${lpAdjustedTop10Pct}%${rawTop10Pct !== null && excludedLpHolders > 0 ? ` (raw ${rawTop10Pct}% before excluding ${excludedLpHolders} LP/vault account(s))` : ""}${devHoldingPct !== null ? `; dev holds ${devHoldingPct}%` : ""}.`
      : "Top holder breakdown unavailable.",
    sources: sources.holders.length > 0 ? sources.holders : sources.security,
  });

  // R8: Volume, Wash-Trade & Price Structure (GMGN holder-aware wash + OHLCV dump/collapse)
  const volRatio = reserveUsd > 0 ? +(volume24hUsd / reserveUsd).toFixed(2) : 0;
  const totalTx = (bestPool?.txns24h.buys || 0) + (bestPool?.txns24h.sells || 0);
  const buyPct = totalTx > 0 ? (bestPool!.txns24h.buys / totalTx) * 100 : 50;

  // GMGN rule: high vol/liq on a small pool with >=150 holders is a real breakout, not wash trading.
  const rawHighVolRatio = reserveUsd > 0 && reserveUsd < 500_000 && volRatio > 25;
  const washFlag =
    (rawHighVolRatio && (holdersCount === null || holdersCount < 150)) ||
    (totalTx > 100 && (buyPct > 95 || buyPct < 5));

  const isVolCollapse =
    assetTier === "long-tail" &&
    priceStructure?.volumeCollapseRatio !== null &&
    priceStructure !== null &&
    priceStructure.volumeCollapseRatio < 0.2;
  const isDumpCandle =
    priceStructure?.worstCandlePct !== null &&
    priceStructure !== null &&
    priceStructure.worstCandlePct < (assetTier === "long-tail" ? -35 : -40);
  const isSevereDrawdown =
    priceStructure?.drawdown24hPct !== null &&
    priceStructure !== null &&
    priceStructure.drawdown24hPct > (assetTier === "long-tail" ? 60 : 50);

  const r8Warn = washFlag || isVolCollapse || isDumpCandle || isSevereDrawdown;
  const r8Reasons: string[] = [];
  if (washFlag) {
    r8Reasons.push(
      `Wash/one-sided flow (${volRatio}x vol/liq, ${Math.round(buyPct)}% buys${holdersCount ? `, ${holdersCount} holders` : ""})`
    );
  }
  if (isVolCollapse && priceStructure?.volumeCollapseRatio !== null) {
    r8Reasons.push(
      `Volume collapsed to ${Math.round(priceStructure.volumeCollapseRatio * 100)}% of prior 12h baseline`
    );
  }
  if (isDumpCandle && priceStructure?.worstCandlePct !== null) {
    r8Reasons.push(`Single-hour crash candle of ${priceStructure.worstCandlePct}%`);
  }
  if (isSevereDrawdown && priceStructure?.drawdown24hPct !== null) {
    r8Reasons.push(`Severe -${priceStructure.drawdown24hPct}% drawdown from 24h peak`);
  }

  rules.push({
    id: "R8",
    name: "Volume, Wash & Price Structure",
    status: !bestPool ? "skip" : r8Warn ? "warn" : "pass",
    observed: bestPool
      ? `${volRatio}x vol/liq · ${Math.round(buyPct)}% buys${priceStructure?.drawdown24hPct !== null && priceStructure ? ` · -${priceStructure.drawdown24hPct}% DD` : ""}`
      : "No pool",
    threshold: "No wash flow, < 20% vol collapse, or crash dump",
    detail: r8Warn
      ? `${r8Reasons.join("; ")}.`
      : rawHighVolRatio && holdersCount !== null && holdersCount >= 150
      ? `High velocity (${volRatio}x vol/liq) backed by ${holdersCount.toLocaleString()} holders — organic breakout flow, no crash structure.`
      : `24h volume ${formatUsd(volume24hUsd, { compact: true })} across ${totalTx.toLocaleString()} txns looks organic${priceStructure?.volumeCollapseRatio ? ` (12h vol ratio ${priceStructure.volumeCollapseRatio}x)` : ""}.`,
    sources: [...sources.pool, ...(sources.ohlcv || [])],
  });

  // R9: Wallet Position Cap
  let walletSnap: MarketSnapshot["wallet"] = null;
  if (wallet) {
    const positionPct =
      wallet.totalValueUsd > 0 ? +((intent.sizeUsd / wallet.totalValueUsd) * 100).toFixed(1) : 100;
    walletSnap = {
      address: wallet.address,
      totalValueUsd: +wallet.totalValueUsd.toFixed(2),
      positionPct,
      realizedPnlUsd: wallet.realizedPnlUsd,
      unrealizedPnlUsd: wallet.unrealizedPnlUsd,
    };
    rules.push({
      id: "R9",
      name: "Wallet Position Cap",
      status: positionPct > mandate.maxPositionPct ? "fail" : "pass",
      observed: `${positionPct}% of ${formatUsd(wallet.totalValueUsd)}`,
      threshold: `<= ${mandate.maxPositionPct}%`,
      detail:
        positionPct > mandate.maxPositionPct
          ? `Trade size (${formatUsd(intent.sizeUsd)}) is ${positionPct}% of wallet equity, exceeding the ${mandate.maxPositionPct}% mandate limit.`
          : `Trade size is ${positionPct}% of wallet value (${formatUsd(wallet.totalValueUsd)}), within cap.`,
      sources: sources.wallet,
    });
  } else {
    rules.push({
      id: "R9",
      name: "Wallet Position Cap",
      status: "skip",
      observed: "No wallet supplied",
      threshold: `<= ${mandate.maxPositionPct}%`,
      detail: "Provide a Solana wallet address (read-only) to enforce portfolio exposure caps.",
      sources: [],
    });
  }

  // R10: Mem0 Risk Memory
  const riskMemories = memories.filter((m) =>
    ["rug", "breach", "loss"].includes((m.severity || "").toLowerCase())
  );
  rules.push({
    id: "R10",
    name: "Mem0 Risk Memory",
    status: riskMemories.length > 0 ? "warn" : "pass",
    observed:
      riskMemories.length > 0
        ? `${riskMemories.length} risk memory match(es)`
        : `${memories.length} memory check(s), 0 red flags`,
    threshold: "Prior rug/breach/loss downgrades verdict",
    detail:
      riskMemories.length > 0
        ? `Recalled prior risk lesson (${riskMemories[0].text.slice(0, 120)}…). Verdict downgraded one level.`
        : "No prior failures, rugs, or policy breaches recalled in Mem0 for this asset.",
    sources: [
      {
        provider: "mem0",
        endpoint: "mem0/v3/memories/search",
        fetchedAt: new Date().toISOString(),
      },
    ],
  });

  // R11: Smart Money / Top Traders (Tier-aware: arb rotation on blue-chips is advisory, not a rug warn)
  if (smartMoney && smartMoney.status !== "unavailable") {
    const r11Warn = smartMoney.status === "exited" && assetTier === "long-tail";
    rules.push({
      id: "R11",
      name: isEstablishedOrRwa ? "Smart Money Flow (Tier-Aware)" : "Smart Money Flow",
      status: r11Warn ? "warn" : "pass",
      observed: `${smartMoney.profitableTraders}/${smartMoney.topTradersCount} profitable · ${smartMoney.exitedPct}% exited`,
      threshold: isEstablishedOrRwa ? "Advisory only (established asset)" : "< 80% top traders exited",
      detail:
        smartMoney.status === "exited" && isEstablishedOrRwa
          ? `${assetTierLabel}: ${smartMoney.exitedPct}% of historical top-PnL traders hold 0 balance (normal arb/swing turnover on liquid blue-chips — advisory only).`
          : smartMoney.status === "exited"
          ? `${smartMoney.exitedPct}% of top traders on this long-tail token have already exited their position.`
          : `${smartMoney.profitableTraders} profitable top traders active (${smartMoney.status}).`,
      sources: sources.traders,
    });
  } else {
    rules.push({
      id: "R11",
      name: "Smart Money Flow",
      status: "skip",
      observed: "Requires CoinGecko Pro",
      threshold: "< 80% top traders exited",
      detail: "Top-trader flow activates automatically when CoinGecko Analyst/Pro key is active.",
      sources: [],
    });
  }

  // R12: Active LP Drain Guard (CoinGecko Pro liquidity_events)
  if (liquidityFlow && reserveUsd > 0) {
    const drainPct = Number(((liquidityFlow.removes24hUsd / reserveUsd) * 100).toFixed(1));
    const isHeavyDrain =
      liquidityFlow.netFlow24hUsd < 0 && liquidityFlow.removes24hUsd >= 5000 && drainPct >= 25;
    const isWarnDrain =
      !isHeavyDrain &&
      liquidityFlow.netFlow24hUsd < 0 &&
      liquidityFlow.removes24hUsd >= 2000 &&
      drainPct >= 10;

    rules.push({
      id: "R12",
      name: "Active LP Drain Guard",
      status: isHeavyDrain ? "fail" : isWarnDrain ? "warn" : "pass",
      observed: `+${formatUsd(liquidityFlow.adds24hUsd, { compact: true })} / -${formatUsd(liquidityFlow.removes24hUsd, { compact: true })} (${drainPct}% pool)`,
      threshold: "< 25% net LP drain (24h)",
      detail: isHeavyDrain
        ? `Heavy liquidity removal detected (${formatUsd(liquidityFlow.removes24hUsd, { compact: true })} removed across ${liquidityFlow.removeCount} event(s), ${drainPct}% of reserve) — possible slow rug.`
        : isWarnDrain
        ? `Elevated LP withdrawals (${formatUsd(liquidityFlow.removes24hUsd, { compact: true })} removed, ${drainPct}% of reserve) with negative 24h net LP flow.`
        : `LP flow stable across recent events (${liquidityFlow.addCount} adds, ${liquidityFlow.removeCount} removes; 60m removes ${formatUsd(liquidityFlow.removes60mUsd, { compact: true })}).`,
      sources: sources.liquidityEvents || [],
    });
  } else {
    const dexLabel = bestPool?.dex ? `DEX "${bestPool.dex}"` : "pool";
    rules.push({
      id: "R12",
      name: "Active LP Drain Guard",
      status: "skip",
      observed: bestPool?.dex ? `Unsupported (${bestPool.dex})` : "No supported pool",
      threshold: "< 25% net LP drain (24h)",
      detail: `CoinGecko Pro tracks LP add/remove events for Solana PumpSwap & Meteora DAMM v2 pools (${dexLabel} not indexed for LP events).`,
      sources: [],
    });
  }

  // R13: Holder Growth & Wash-Pump Guard (CoinGecko Pro holders_chart)
  if (holdersTrend && holdersTrend.points >= 2 && holdersTrend.startHolders > 0) {
    const priceUp24h = bestPool?.priceChange24hPct ?? 0;
    const sharpDecline = holdersTrend.changePct <= -15;
    const washPumpDivergence = priceUp24h >= 25 && holdersTrend.changePct <= -2;

    rules.push({
      id: "R13",
      name: "Holder Growth Guard",
      status: sharpDecline || washPumpDivergence ? "warn" : "pass",
      observed: `${holdersTrend.startHolders.toLocaleString()} -> ${holdersTrend.endHolders.toLocaleString()} (${holdersTrend.changePct >= 0 ? "+" : ""}${holdersTrend.changePct}%)`,
      threshold: `> -15% over ${holdersTrend.days}d & no pump divergence`,
      detail: washPumpDivergence
        ? `Wash-pump divergence: price jumped +${priceUp24h.toFixed(1)}% in 24h while unique holders shrank ${holdersTrend.changePct}% over ${holdersTrend.days}d.`
        : sharpDecline
        ? `Unique holder count declined ${holdersTrend.changePct}% over ${holdersTrend.days}d (${holdersTrend.startHolders.toLocaleString()} to ${holdersTrend.endHolders.toLocaleString()}).`
        : `Healthy holder trend over ${holdersTrend.days}d (${holdersTrend.endHolders.toLocaleString()} holders, ${holdersTrend.changePct >= 0 ? "+" : ""}${holdersTrend.changePct}%).`,
      sources: sources.holdersChart || [],
    });
  } else {
    rules.push({
      id: "R13",
      name: "Holder Growth Guard",
      status: "skip",
      observed: "Unavailable for mint",
      threshold: "> -15% over 7d",
      detail: "Historical holder count trend unavailable for this token on CoinGecko.",
      sources: [],
    });
  }

  // Compute GMGN-inspired 0-100 continuous composite safety score
  // (Contract & Liquidity 45% + Holders 35% + Price & Flow 20%) directly from live CoinGecko metrics.
  const byId = new Map(rules.map((r) => [r.id, r]));
  const gtScore = security?.gtScore ?? null;

  let contractScore = 100;
  if (isHoneypot === true) {
    contractScore = 0;
  } else {
    if (byId.get("R1")?.status === "fail") contractScore -= 55;
    if (byId.get("R5")?.status === "fail") contractScore -= 40;
    if (byId.get("R4")?.status === "warn") contractScore -= 18;
    if (gtScore !== null && gtScore < 100) {
      contractScore -= (100 - Math.max(0, gtScore)) * 0.22;
    }
    // Continuous liquidity depth factor
    if (evaluatedLiquidityUsd < 5_000_000) {
      if (evaluatedLiquidityUsd >= 1_000_000) {
        contractScore -= ((5_000_000 - evaluatedLiquidityUsd) / 4_000_000) * 4;
      } else if (evaluatedLiquidityUsd >= 250_000) {
        contractScore -= 4 + ((1_000_000 - evaluatedLiquidityUsd) / 750_000) * 6;
      } else if (evaluatedLiquidityUsd >= 50_000) {
        contractScore -= 10 + ((250_000 - evaluatedLiquidityUsd) / 200_000) * 8;
      } else {
        contractScore -= 18 + ((50_000 - Math.max(0, evaluatedLiquidityUsd)) / 50_000) * 18;
      }
    }
    // Continuous slippage factor
    if (estSlippagePct === null) {
      contractScore -= 25;
    } else if (estSlippagePct > 0) {
      contractScore -= Math.min(35, estSlippagePct * 4.5);
    }
    // Continuous pool age factor (< 7 days)
    if (ageHours !== null && ageHours < 168) {
      contractScore -= ((168 - Math.max(0, ageHours)) / 168) * 12;
    }
    // Active LP drain factor
    if (liquidityFlow && reserveUsd > 0 && liquidityFlow.netFlow24hUsd < 0) {
      const drainPct = (liquidityFlow.removes24hUsd / reserveUsd) * 100;
      if (drainPct > 2) contractScore -= Math.min(35, drainPct * 1.1);
    }
  }
  contractScore = Math.round(Math.max(0, Math.min(100, contractScore)));

  let holdersScore = 100;
  if (isShellToken) {
    holdersScore -= 60;
  } else {
    if (lpAdjustedTop10Pct !== null) {
      if (isEstablishedOrRwa) {
        if (lpAdjustedTop10Pct > 25) {
          holdersScore -= Math.min(28, (lpAdjustedTop10Pct - 25) * 0.28);
        }
      } else if (lpAdjustedTop10Pct > 15) {
        holdersScore -= Math.min(50, (lpAdjustedTop10Pct - 15) * 0.65);
      }
    }
    if (holdersCount !== null && holdersCount > 0) {
      if (holdersCount < 200) holdersScore -= 22;
      else if (holdersCount < 1_000) holdersScore -= 12;
      else if (holdersCount < 10_000) holdersScore -= 6;
      else if (holdersCount < 100_000) holdersScore -= 2;
    }
    if (devHoldingPct !== null && devHoldingPct > 0) {
      holdersScore -= Math.min(25, devHoldingPct * 2.2);
    }
  }
  if (holdersTrend && holdersTrend.changePct < 0) {
    holdersScore -= Math.min(18, Math.abs(holdersTrend.changePct) * 0.9);
  }
  if (smartMoney?.exitedPct !== null && smartMoney?.exitedPct !== undefined) {
    if (assetTier === "long-tail" && smartMoney.exitedPct > 40) {
      holdersScore -= Math.min(18, (smartMoney.exitedPct - 40) * 0.35);
    } else if (isEstablishedOrRwa && smartMoney.exitedPct > 60) {
      holdersScore -= Math.min(4, (smartMoney.exitedPct - 60) * 0.1);
    }
  }
  holdersScore = Math.round(Math.max(0, Math.min(100, holdersScore)));

  let priceScore = 100;
  if (priceStructure?.drawdown24hPct !== null && priceStructure) {
    priceScore -= Math.min(35, priceStructure.drawdown24hPct * 0.55);
  }
  if (priceStructure?.worstCandlePct !== null && priceStructure && priceStructure.worstCandlePct < -5) {
    priceScore -= Math.min(25, Math.abs(priceStructure.worstCandlePct + 5) * 0.65);
  }
  if (priceStructure?.volumeCollapseRatio !== null && priceStructure && priceStructure.volumeCollapseRatio < 0.5) {
    priceScore -= Math.min(22, (0.5 - priceStructure.volumeCollapseRatio) * 55);
  }
  if (totalTx >= 20) {
    const flowSkew = Math.abs(buyPct - 50);
    if (flowSkew > 15) priceScore -= Math.min(14, (flowSkew - 15) * 0.4);
  }
  if (washFlag) priceScore -= 15;
  if (riskMemories.length > 0) priceScore -= Math.min(35, riskMemories.length * 18);
  priceScore = Math.round(Math.max(0, Math.min(100, priceScore)));

  let compositeTotal = Math.round(contractScore * 0.45 + holdersScore * 0.35 + priceScore * 0.2);

  // Separate short-term Execution Advisory (GMGN principle: timing != structural safety)
  let executionAdvisory: string | null = null;
  if (bestPool) {
    if (bestPool.priceChange1hPct <= -5) {
      executionAdvisory = `Active 1h pullback (${bestPool.priceChange1hPct.toFixed(1)}%): consider splitting order size or using a limit entry rather than a single market swap.`;
    } else if (bestPool.priceChange24hPct <= -10) {
      executionAdvisory = `Elevated 24h volatility (${bestPool.priceChange24hPct.toFixed(1)}%): structural safety is evaluated separately from short-term momentum; consider scaling in.`;
    } else if (totalTx >= 50 && buyPct < 35) {
      executionAdvisory = `Short-term sell pressure (${Math.round(buyPct)}% buys across ${totalTx.toLocaleString()} txns): consider waiting for buy-side stabilization or lowering size.`;
    }
  }

  // Compute deterministic verdict
  const fails = rules.filter((r) => r.status === "fail");
  const warns = rules.filter((r) => r.status === "warn");

  let verdict: Verdict = fails.length > 0 ? "VETO" : warns.length > 0 ? "CAUTION" : "APPROVE";

  // R10 learning-loop downgrade: a prior loss/rug/breach pushes APPROVE -> CAUTION or CAUTION -> VETO
  if (riskMemories.length > 0 && verdict !== "VETO") {
    verdict = verdict === "APPROVE" ? "CAUTION" : "VETO";
  }

  // Proportional score alignment with hard stops (preserves per-token spread instead of flattening to 79/39)
  if (isHoneypot === true) {
    compositeTotal = 0;
  } else if (verdict === "VETO") {
    compositeTotal = Math.max(5, Math.min(44, Math.round(compositeTotal * 0.48) - fails.length * 4));
  } else if (verdict === "CAUTION" && compositeTotal >= 80) {
    compositeTotal = Math.max(52, Math.min(78, Math.round(compositeTotal * 0.84) - warns.length * 2));
  }

  const safetyScore: SafetyScoreBreakdown = {
    total: compositeTotal,
    contract: contractScore,
    holders: holdersScore,
    priceAction: priceScore,
    label:
      compositeTotal >= 80
        ? "Buyable"
        : compositeTotal >= 60
        ? "Buyable with Conditions"
        : compositeTotal >= 40
        ? "Not Advised"
        : "Do Not Buy",
  };

  const reasons = [
    ...fails.map((r) => `${r.id} ${r.name}: ${r.detail}`),
    ...warns.map((r) => `${r.id} ${r.name}: ${r.detail}`),
  ];
  if (reasons.length === 0) {
    reasons.push(
      `All active rules passed (${assetTierLabel}, ${formatUsd(evaluatedLiquidityUsd, { compact: true })} liquidity, ~${estSlippagePct ?? 0}% est. slippage, safety score ${safetyScore.total}/100).`
    );
  }

  const snapshot: MarketSnapshot = {
    priceUsd,
    pool: bestPool
      ? {
          address: bestPool.address,
          name: bestPool.name,
          dex: bestPool.dex,
          reserveUsd: bestPool.reserveUsd,
          volume24hUsd: bestPool.volume24hUsd,
          priceChange24hPct: bestPool.priceChange24hPct,
          createdAt: bestPool.createdAt,
          txns24h: bestPool.txns24h,
        }
      : null,
    totalLiquidityUsd,
    poolCount: allPools.length,
    fdvUsd,
    marketCapUsd,
    security: {
      gtScore: security?.gtScore ?? null,
      mintAuthority,
      freezeAuthority,
      isHoneypot,
      developerHoldingPct: devHoldingPct,
      holdersCount,
      rawTop10Pct,
      lpAdjustedTop10Pct,
      excludedLpHolders,
    },
    slippage: {
      estimatedPct: estSlippagePct,
      model: "constant-product-estimate",
      sizeUsd: intent.sizeUsd,
    },
    smartMoney,
    wallet: walletSnap,
    liquidityFlow: liquidityFlow ?? null,
    holdersTrend: holdersTrend ?? null,
    assetTier,
    safetyScore,
    priceStructure,
    executionAdvisory,
  };

  return { rules, snapshot, verdict, reasons, assetTier, assetTierLabel };
}

export interface RunArbiterParams {
  intent: TradeIntent;
  agentId: string;
  ownerId: string | null;
  mandateOverride?: Partial<Mandate>;
  persist?: boolean;
}

export async function runArbiterCheck(params: RunArbiterParams): Promise<Receipt> {
  const mandate: Mandate = { ...DEFAULT_MANDATE, ...(params.mandateOverride || {}) };
  const intent: TradeIntent = {
    token: params.intent.token.trim(),
    side: params.intent.side === "sell" ? "sell" : "buy",
    sizeUsd: Math.max(1, Number(params.intent.sizeUsd) || 100),
    wallet: params.intent.wallet?.trim() || undefined,
    rationale: params.intent.rationale?.trim() || undefined,
  };

  const apiTraces: ApiTrace[] = [];

  const [slotRes, resolution] = await Promise.all([
    getCurrentSlot(),
    resolveSolanaToken(intent.token),
  ]);
  apiTraces.push(slotRes.trace, ...resolution.traces);

  if (!resolution.resolved || resolution.pools.length === 0) {
    const now = new Date().toISOString();
    const failRule: RuleResult = {
      id: "R1",
      name: "Canonical Mint Check",
      status: "fail",
      observed: `Unresolved: "${intent.token}"`,
      threshold: "Must resolve to an active Solana pool",
      detail: `CoinGecko could not find an active Solana DEX pool for "${intent.token}".`,
      sources: resolution.sources,
    };
    const draft = {
      agentId: params.agentId,
      ownerId: params.ownerId,
      createdAt: now,
      solana: { slot: slotRes.slot, rpc: rpcLabel(), fetchedAt: slotRes.fetchedAt },
      intent,
      token: resolution.resolved,
      snapshot: null,
      mandate,
      rules: [failRule],
      memories: [],
      verdict: "VETO" as Verdict,
      reasons: [failRule.detail],
      explanation: `VETO: Could not verify "${intent.token}" on any Solana DEX pool via CoinGecko. No trade allowed on an unresolved token.`,
      apiTraces,
      newsContext: [],
    };
    if (params.persist === false) {
      return { ...draft, id: "preview", seq: 0, version: 1, prevHash: "0".repeat(64), hash: "0".repeat(64) };
    }
    const receipt = await appendReceipt(draft);
    const memRes = await remember({
      scope: "agent",
      agentId: params.agentId,
      kind: "verdict",
      severity: "loss",
      symbol: intent.token,
      receiptHash: receipt.hash,
      text: `VETO on unresolved token "${intent.token}" (${intent.side.toUpperCase()} $${intent.sizeUsd}). Receipt ${receipt.id} | hash ${receipt.hash.slice(0, 16)} | slot #${receipt.solana.slot ?? "N/A"}.`,
    });
    const updated = await saveMem0Decision(receipt.id, {
      id: memRes.id,
      scope: "agent",
      backend: memRes.backend,
      writtenAt: new Date().toISOString(),
      error: memRes.error ?? null,
    });
    return updated || receipt;
  }

  const resolved = resolution.resolved;
  const bestPool = resolution.pools[0] || null;
  const cgMode = getCoinGeckoMode();

  const memQuery = `${resolved.symbol} ${resolved.mint} ${intent.rationale || "risk rug outcome"}`;
  const memStart = Date.now();

  const lpEventPool = resolution.pools.find((p) => {
    const d = (p.dex || "").toLowerCase();
    return d === "pumpswap" || d === "meteora-damm-v2";
  });

  const [
    topHoldersRes,
    topTradersRes,
    liquidityEventsRes,
    holdersChartRes,
    ohlcvRes,
    rpcAudit,
    walletRes,
    agentMems,
    globalMems,
    newsRes,
  ] = await Promise.all([
    getTopHolders(resolved.mint, 15),
    getTopTraders(resolved.mint),
    lpEventPool ? getPoolLiquidityEvents(lpEventPool.address) : Promise.resolve(null),
    getTokenHoldersChart(resolved.mint, "7"),
    bestPool ? getPoolOhlcv(bestPool.address, "hour", { limit: 48 }).catch(() => null) : Promise.resolve(null),
    // Call lightweight RPC mint check when CoinGecko didn't supply authorities or top_holders
    cgMode.tier !== "pro" || resolution.security?.freezeAuthority === null
      ? getMintAuditRpc(resolved.mint)
      : Promise.resolve(null),
    intent.wallet && isLikelySolanaAddress(intent.wallet)
      ? getWalletSnapshot(intent.wallet).catch(() => null)
      : Promise.resolve(null),
    recall(memQuery, { scope: "agent", agentId: params.agentId, mint: resolved.mint, topK: 4 }),
    recall(memQuery, { scope: "global", mint: resolved.mint, topK: 4 }),
    getCoinNewsAndInsights(resolved.coingeckoCoinId),
  ]);

  if (topHoldersRes) apiTraces.push(topHoldersRes.trace);
  if (topTradersRes) apiTraces.push(topTradersRes.trace);
  if (liquidityEventsRes) apiTraces.push(liquidityEventsRes.trace);
  if (holdersChartRes) apiTraces.push(holdersChartRes.trace);
  if (ohlcvRes) apiTraces.push(ohlcvRes.trace);
  if (rpcAudit) apiTraces.push(rpcAudit.trace);
  if (walletRes) apiTraces.push(...walletRes.traces);
  if (newsRes.trace) apiTraces.push(newsRes.trace);

  const combinedMemories: MemoryCitation[] = [];
  const seenMem = new Set<string>();
  for (const m of [...agentMems, ...globalMems]) {
    const key = `${m.scope}:${m.text}`;
    if (seenMem.has(key)) continue;
    seenMem.add(key);
    combinedMemories.push({
      id: m.id,
      text: m.text,
      scope: m.scope,
      receiptHash: m.receiptHash,
      severity: m.severity,
      backend: m.backend,
    });
  }

  apiTraces.push({
    provider: "mem0",
    endpoint: `mem0/search(agent:${params.agentId} + global)`,
    tier: combinedMemories.some((m) => m.backend === "mem0") ? "mem0" : "local",
    fetchedAt: new Date().toISOString(),
    status: 200,
    durationMs: Date.now() - memStart,
    summary: `Recalled ${combinedMemories.length} memory record(s)`,
  });

  const evaluated = evaluateRules({
    intent,
    mandate,
    resolved,
    tokenSnap: resolution.tokenSnap,
    bestPool,
    allPools: resolution.pools,
    security: resolution.security,
    topHolders: topHoldersRes?.value ?? null,
    topTraders: topTradersRes?.value ?? null,
    rpcAudit,
    wallet: walletRes,
    liquidityFlow: liquidityEventsRes?.value ?? null,
    holdersTrend: holdersChartRes?.value ?? null,
    ohlcvBars: ohlcvRes?.value ?? null,
    memories: combinedMemories,
    sources: {
      token: resolution.sources.slice(0, 1),
      pool: resolution.sources.slice(0, 2),
      security: resolution.sources.slice(-1),
      holders: topHoldersRes ? [topHoldersRes.source] : [],
      traders: topTradersRes ? [topTradersRes.source] : [],
      wallet: walletRes?.sources || [],
      liquidityEvents: liquidityEventsRes ? [liquidityEventsRes.source] : [],
      holdersChart: holdersChartRes ? [holdersChartRes.source] : [],
      ohlcv: ohlcvRes ? [ohlcvRes.source] : [],
    },
  });

  const enrichedToken: ResolvedToken = {
    ...resolved,
    assetTier: evaluated.assetTier,
    assetTierLabel: evaluated.assetTierLabel,
  };

  const fallbackExplanation = `${evaluated.verdict} on ${intent.side.toUpperCase()} ${formatUsd(intent.sizeUsd)} of ${resolved.symbol} (${evaluated.assetTierLabel}, ${formatUsd(evaluated.snapshot.priceUsd)}): ${evaluated.reasons.slice(0, 2).join(" ")}`;

  const llmText = await chat(
    "You are Versal's Arbiter Narrator. Write a crisp 2-sentence plain-English explanation of the deterministic verdict. Use ONLY the exact numbers, asset tier, safety score, rule statuses, and memories provided. Never contradict the verdict.",
    `Verdict: ${evaluated.verdict}\nAsset Tier: ${evaluated.assetTierLabel}\nSafety Score: ${evaluated.snapshot.safetyScore?.total ?? "N/A"}/100 (${evaluated.snapshot.safetyScore?.label ?? ""})\nToken: ${resolved.symbol} (${resolved.mint})\nPrice: ${formatUsd(evaluated.snapshot.priceUsd)}\nPool Reserve: ${formatUsd(evaluated.snapshot.pool?.reserveUsd)} (Total Liquidity: ${formatUsd(evaluated.snapshot.totalLiquidityUsd)})\nSlippage est: ${evaluated.snapshot.slippage.estimatedPct}%\nRules: ${evaluated.rules.map((r) => `${r.id}=${r.status}(${r.observed})`).join(", ")}\nReasons: ${evaluated.reasons.join(" | ")}`,
    { maxTokens: 160, temperature: 0.15, timeoutMs: 7000 }
  );

  const receipt = await (params.persist === false
    ? Promise.resolve<Receipt>({
        id: "preview",
        seq: 0,
        version: 1,
        agentId: params.agentId,
        ownerId: params.ownerId,
        createdAt: new Date().toISOString(),
        solana: { slot: slotRes.slot, rpc: rpcLabel(), fetchedAt: slotRes.fetchedAt },
        intent,
        token: enrichedToken,
        snapshot: evaluated.snapshot,
        mandate,
        rules: evaluated.rules,
        memories: combinedMemories,
        verdict: evaluated.verdict,
        reasons: evaluated.reasons,
        explanation: llmText || fallbackExplanation,
        apiTraces,
        newsContext: newsRes.items,
        prevHash: "0".repeat(64),
        hash: "0".repeat(64),
        anchor: null,
      })
    : appendReceipt({
        agentId: params.agentId,
        ownerId: params.ownerId,
        createdAt: new Date().toISOString(),
        solana: { slot: slotRes.slot, rpc: rpcLabel(), fetchedAt: slotRes.fetchedAt },
        intent,
        token: enrichedToken,
        snapshot: evaluated.snapshot,
        mandate,
        rules: evaluated.rules,
        memories: combinedMemories,
        verdict: evaluated.verdict,
        reasons: evaluated.reasons,
        explanation: llmText || fallbackExplanation,
        apiTraces,
        newsContext: newsRes.items,
      }));

  // Record EVERY persisted arbiter decision in Mem0 linked to its SHA-256 receipt_hash.
  // Use severity "info" for APPROVE/CAUTION so benign decisions do not falsely trigger Rule R10.
  if (params.persist !== false) {
    const isVeto = evaluated.verdict === "VETO";
    const hardSecurityRug =
      isVeto && evaluated.rules.some((r) => ["R1", "R5"].includes(r.id) && r.status === "fail");
    const scope: "agent" | "global" = hardSecurityRug ? "global" : "agent";
    const severity = hardSecurityRug ? "rug" : isVeto ? "loss" : "info";
    const memRes = await remember({
      scope,
      agentId: params.agentId,
      kind: hardSecurityRug ? "rug" : "verdict",
      severity,
      mint: resolved.mint,
      symbol: resolved.symbol,
      receiptHash: receipt.hash,
      text: `${evaluated.verdict} on ${intent.side.toUpperCase()} $${intent.sizeUsd} ${resolved.symbol} (${shortAddress(resolved.mint)}): ${evaluated.reasons[0] || "Policy passed"}. Receipt ${receipt.id} | hash ${receipt.hash.slice(0, 16)} | slot #${receipt.solana.slot ?? "N/A"}.`,
    });
    const updated = await saveMem0Decision(receipt.id, {
      id: memRes.id,
      scope,
      backend: memRes.backend,
      writtenAt: new Date().toISOString(),
      error: memRes.error ?? null,
    });
    if (updated) return updated;
  }

  return receipt;
}

/**
 * "Why Did It Move?" analyzer: pulls live CoinGecko pool stats, 1h/24h OHLCV,
 * recent news, and Mem0 memories to attribute a token's price action strictly to real data.
 */
export async function analyzeWhyMoved(tokenInput: string, agentId = "versal-analyst"): Promise<{
  token: ResolvedToken | null;
  pool: PoolSnapshot | null;
  summary: string;
  metrics: Record<string, string | number | null>;
  memories: MemoryCitation[];
  traces: ApiTrace[];
}> {
  const res = await resolveSolanaToken(tokenInput);
  const traces = [...res.traces];
  const pool = res.pools[0] || null;

  if (!res.resolved || !pool) {
    return {
      token: res.resolved,
      pool: null,
      summary: `Could not locate an active Solana pool for "${tokenInput}" on CoinGecko.`,
      metrics: {},
      memories: [],
      traces,
    };
  }

  const [ohlcvRes, newsRes, mems] = await Promise.all([
    getPoolOhlcv(pool.address, "hour", { limit: 24 }).catch(() => null),
    getCoinNewsAndInsights(res.resolved.coingeckoCoinId),
    recall(`${res.resolved.symbol} ${res.resolved.mint} move catalyst`, {
      scope: "agent",
      agentId,
      mint: res.resolved.mint,
      topK: 3,
    }),
  ]);

  if (ohlcvRes) traces.push(ohlcvRes.trace);
  if (newsRes.trace) traces.push(newsRes.trace);

  const totalTx = pool.txns24h.buys + pool.txns24h.sells;
  const buyShare = totalTx > 0 ? Math.round((pool.txns24h.buys / totalTx) * 100) : 50;
  const volRatio = pool.reserveUsd > 0 ? +(pool.volume24hUsd / pool.reserveUsd).toFixed(2) : 0;

  const fallback = `${res.resolved.symbol} is trading at ${formatUsd(pool.baseTokenPriceUsd)} (${pool.priceChange24hPct >= 0 ? "+" : ""}${pool.priceChange24hPct.toFixed(2)}% 24h, ${pool.priceChange1hPct >= 0 ? "+" : ""}${pool.priceChange1hPct.toFixed(2)}% 1h) on ${pool.dex || "Solana DEX"} with ${formatUsd(pool.volume24hUsd, { compact: true })} volume (${volRatio}x reserve) and ${buyShare}% buy-side flow across ${totalTx.toLocaleString()} txns.`;

  const llmSummary = await chat(
    "You explain why a Solana token moved using ONLY the verified CoinGecko metrics, news, and Mem0 history provided. Cite exact percentages and dollar amounts. Keep it under 3 sentences.",
    `Token: ${res.resolved.symbol} (${res.resolved.mint})\nPrice: ${formatUsd(pool.baseTokenPriceUsd)}\n1h Change: ${pool.priceChange1hPct}%\n24h Change: ${pool.priceChange24hPct}%\n24h Volume: ${formatUsd(pool.volume24hUsd, { compact: true })} (${volRatio}x pool reserve)\nTxns: ${pool.txns24h.buys} buys vs ${pool.txns24h.sells} sells (${buyShare}% buys)\nNews: ${newsRes.items.map((n) => n.title).join(" | ") || "None"}\nMemories: ${mems.map((m) => m.text).join(" | ") || "None"}`,
    { maxTokens: 180, temperature: 0.2, timeoutMs: 7000 }
  );

  return {
    token: res.resolved,
    pool,
    summary: llmSummary || fallback,
    metrics: {
      priceUsd: pool.baseTokenPriceUsd,
      change1hPct: pool.priceChange1hPct,
      change24hPct: pool.priceChange24hPct,
      volume24hUsd: pool.volume24hUsd,
      reserveUsd: pool.reserveUsd,
      volToLiquidityRatio: volRatio,
      buySharePct: buyShare,
      totalTxns24h: totalTx,
      gtScore: res.security?.gtScore ?? null,
    },
    memories: mems,
    traces,
  };
}
