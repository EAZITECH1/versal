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
  type Mandate,
  type MarketSnapshot,
  type MemoryCitation,
  type Receipt,
  type ResolvedToken,
  type RuleResult,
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

function isLpOrBurnAddress(
  address: string,
  label: string | null,
  knownPoolAddresses: Set<string>
): boolean {
  if (knownPoolAddresses.has(address)) return true;
  if (address === "11111111111111111111111111111111") return true;
  if (!label) return false;
  const low = label.toLowerCase();
  return LP_LABEL_KEYWORDS.some((kw) => low.includes(kw));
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
  };
}

/**
 * Pure deterministic policy evaluation (R1–R13).
 * Returns rule results, computed snapshot, verdict, and plain deterministic reasons.
 */
export function evaluateRules(input: EvaluateInput): {
  rules: RuleResult[];
  snapshot: MarketSnapshot;
  verdict: Verdict;
  reasons: string[];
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
    memories,
    sources,
  } = input;

  const priceUsd = tokenSnap?.priceUsd ?? bestPool?.baseTokenPriceUsd ?? null;
  const reserveUsd = bestPool?.reserveUsd ?? tokenSnap?.totalReserveUsd ?? 0;
  const totalLiquidityUsd =
    allPools.reduce((s, p) => s + p.reserveUsd, 0) || tokenSnap?.totalReserveUsd || reserveUsd;
  const volume24hUsd = bestPool?.volume24hUsd ?? tokenSnap?.volume24hUsd ?? 0;

  // Constant-product slippage estimate: Δp ≈ Δx / (R + Δx)
  const estSlippagePct =
    reserveUsd > 0 && intent.sizeUsd > 0 ? +((intent.sizeUsd / (reserveUsd + intent.sizeUsd)) * 100).toFixed(2) : null;

  // Authorities: CoinGecko info first, Solana RPC fallback
  const mintAuthority = security?.mintAuthority ?? rpcAudit?.mintAuthority ?? null;
  const freezeAuthority = security?.freezeAuthority ?? rpcAudit?.freezeAuthority ?? null;
  const isHoneypot = security?.isHoneypot ?? null;
  const devHoldingPct = security?.developerHoldingPct ?? null;

  // LP-adjusted top-10 holder concentration
  const knownPools = new Set(allPools.map((p) => p.address));
  if (bestPool) knownPools.add(bestPool.address);

  let rawTop10Pct: number | null = security?.top10Pct ?? null;
  let lpAdjustedTop10Pct: number | null = null;
  let excludedLpHolders = 0;

  if (topHolders && topHolders.length > 0) {
    rawTop10Pct = +topHolders.slice(0, 10).reduce((s, h) => s + h.percentage, 0).toFixed(2);
    const nonLp = topHolders.filter((h) => {
      const lp = isLpOrBurnAddress(h.address, h.label, knownPools);
      if (lp) excludedLpHolders++;
      return !lp;
    });
    lpAdjustedTop10Pct = +nonLp.slice(0, 10).reduce((s, h) => s + h.percentage, 0).toFixed(2);
  } else if (rpcAudit && rpcAudit.largestAccounts.length > 0) {
    rawTop10Pct = +rpcAudit.largestAccounts.slice(0, 10).reduce((s, h) => s + h.percentage, 0).toFixed(2);
    const nonLp = rpcAudit.largestAccounts.filter((h) => {
      const lp = knownPools.has(h.address);
      if (lp) excludedLpHolders++;
      return !lp;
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
      observed: `${resolved.symbol} (${shortAddress(resolved.mint)})`,
      threshold: "No higher-liquidity lookalike conflict",
      detail: resolved.isRwa
        ? `Resolved as ${resolved.rwaLabel || "Tokenized RWA"} on Solana.`
        : `Resolved ${resolved.symbol} cleanly (${resolved.lookalikes.length} smaller lookalike(s) ignored).`,
      sources: sources.token,
    });
  }

  // R2: Pool Liquidity
  rules.push({
    id: "R2",
    name: "Pool Liquidity Depth",
    status:
      reserveUsd < mandate.minLiquidityUsd
        ? "fail"
        : reserveUsd < mandate.warnLiquidityUsd
        ? "warn"
        : "pass",
    observed: formatUsd(reserveUsd, { compact: true }),
    threshold: `>= ${formatUsd(mandate.minLiquidityUsd, { compact: true })} (warn < ${formatUsd(mandate.warnLiquidityUsd, { compact: true })})`,
    detail:
      reserveUsd < mandate.minLiquidityUsd
        ? `Primary pool liquidity (${formatUsd(reserveUsd, { compact: true })}) is below hard minimum.`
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
  const ageHours =
    bestPool?.createdAt ? +((Date.now() - new Date(bestPool.createdAt).getTime()) / 3_600_000).toFixed(1) : null;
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

  // R7: LP-Adjusted Top-10 Holder Concentration
  const holderStatus =
    lpAdjustedTop10Pct === null
      ? "skip"
      : lpAdjustedTop10Pct > mandate.maxTop10HolderPct || (devHoldingPct !== null && devHoldingPct > 10)
      ? "warn"
      : "pass";
  rules.push({
    id: "R7",
    name: "LP-Adjusted Top-10 Holders",
    status: holderStatus,
    observed:
      lpAdjustedTop10Pct !== null
        ? `${lpAdjustedTop10Pct}%${excludedLpHolders > 0 ? ` (${excludedLpHolders} LP excluded)` : ""}`
        : "Unavailable",
    threshold: `<= ${mandate.maxTop10HolderPct}%`,
    detail:
      lpAdjustedTop10Pct !== null
        ? `Non-LP top-10 concentration is ${lpAdjustedTop10Pct}%${rawTop10Pct !== null && excludedLpHolders > 0 ? ` (raw ${rawTop10Pct}% before excluding ${excludedLpHolders} LP/burn account(s))` : ""}${devHoldingPct !== null ? `; dev holds ${devHoldingPct}%` : ""}.`
        : "Top holder breakdown unavailable.",
    sources: sources.holders.length > 0 ? sources.holders : sources.security,
  });

  // R8: Volume / Liquidity Sanity
  const volRatio = reserveUsd > 0 ? +(volume24hUsd / reserveUsd).toFixed(2) : 0;
  const totalTx = (bestPool?.txns24h.buys || 0) + (bestPool?.txns24h.sells || 0);
  const buyPct = totalTx > 0 ? (bestPool!.txns24h.buys / totalTx) * 100 : 50;
  const washFlag =
    (reserveUsd > 0 && reserveUsd < 500_000 && volRatio > 25) ||
    (totalTx > 100 && (buyPct > 95 || buyPct < 5));
  rules.push({
    id: "R8",
    name: "Volume / Flow Sanity",
    status: !bestPool ? "skip" : washFlag ? "warn" : "pass",
    observed: bestPool ? `${volRatio}x vol/liq · ${Math.round(buyPct)}% buys` : "No pool",
    threshold: "No extreme wash ratio or >95% one-sided flow",
    detail: washFlag
      ? `Unusual trading pattern (${volRatio}x 24h volume/liquidity, ${Math.round(buyPct)}% buys across ${totalTx} txns).`
      : `24h volume ${formatUsd(volume24hUsd, { compact: true })} across ${totalTx.toLocaleString()} transactions looks organic.`,
    sources: sources.pool,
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

  // R11: Smart Money / Top Traders (CoinGecko Pro endpoint)
  if (smartMoney && smartMoney.status !== "unavailable") {
    rules.push({
      id: "R11",
      name: "Smart Money Flow",
      status: smartMoney.status === "exited" ? "warn" : "pass",
      observed: `${smartMoney.profitableTraders}/${smartMoney.topTradersCount} profitable · ${smartMoney.exitedPct}% exited`,
      threshold: "< 80% top traders exited",
      detail:
        smartMoney.status === "exited"
          ? `${smartMoney.exitedPct}% of top traders have already exited their position.`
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

  // Compute deterministic verdict
  const fails = rules.filter((r) => r.status === "fail");
  const warns = rules.filter((r) => r.status === "warn");

  let verdict: Verdict = fails.length > 0 ? "VETO" : warns.length > 0 ? "CAUTION" : "APPROVE";

  // R10 learning-loop downgrade: a prior loss/rug/breach pushes APPROVE -> CAUTION or CAUTION -> VETO
  if (riskMemories.length > 0 && verdict !== "VETO") {
    verdict = verdict === "APPROVE" ? "CAUTION" : "VETO";
  }

  const reasons = [
    ...fails.map((r) => `${r.id} ${r.name}: ${r.detail}`),
    ...warns.map((r) => `${r.id} ${r.name}: ${r.detail}`),
  ];
  if (reasons.length === 0) {
    reasons.push(
      `All active rules passed (${formatUsd(reserveUsd, { compact: true })} pool liquidity, ~${estSlippagePct ?? 0}% estimated slippage, authorities safe).`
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
    fdvUsd: tokenSnap?.fdvUsd ?? bestPool?.fdvUsd ?? null,
    marketCapUsd: tokenSnap?.marketCapUsd ?? bestPool?.marketCapUsd ?? null,
    security: {
      gtScore: security?.gtScore ?? null,
      mintAuthority,
      freezeAuthority,
      isHoneypot,
      developerHoldingPct: devHoldingPct,
      holdersCount: security?.holdersCount ?? null,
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
  };

  return { rules, snapshot, verdict, reasons };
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
    },
  });

  const fallbackExplanation = `${evaluated.verdict} on ${intent.side.toUpperCase()} ${formatUsd(intent.sizeUsd)} of ${resolved.symbol} (${formatUsd(evaluated.snapshot.priceUsd)}): ${evaluated.reasons.slice(0, 2).join(" ")}`;

  const llmText = await chat(
    "You are Versal's Arbiter Narrator. Write a crisp 2-sentence plain-English explanation of the deterministic verdict. Use ONLY the exact numbers, rule statuses, and memories provided. Never contradict the verdict.",
    `Verdict: ${evaluated.verdict}\nToken: ${resolved.symbol} (${resolved.mint})\nPrice: ${formatUsd(evaluated.snapshot.priceUsd)}\nPool Reserve: ${formatUsd(evaluated.snapshot.pool?.reserveUsd)}\nSlippage est: ${evaluated.snapshot.slippage.estimatedPct}%\nRules: ${evaluated.rules.map((r) => `${r.id}=${r.status}(${r.observed})`).join(", ")}\nReasons: ${evaluated.reasons.join(" | ")}`,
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
        token: resolved,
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
        token: resolved,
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
