/**
 * Versal arbiter domain types (shared by server, API, MCP, and UI).
 */

export interface SourceRef {
  provider: "coingecko" | "solana-rpc" | "mem0" | "versal";
  endpoint: string;
  fetchedAt: string;
}

export interface ApiTrace {
  provider: "coingecko" | "solana-rpc" | "mem0";
  endpoint: string;
  tier: "pro" | "demo" | "geckoterminal-free" | "rpc" | "mem0" | "local";
  fetchedAt: string;
  status: number | "cached" | "fallback" | "error";
  durationMs: number;
  summary: string;
}

export type Verdict = "APPROVE" | "CAUTION" | "VETO";
export type RuleStatus = "pass" | "warn" | "fail" | "skip";
export type Side = "buy" | "sell";
export type AssetTier = "rwa" | "established" | "long-tail";

export interface SafetyScoreBreakdown {
  total: number; // 0-100 composite
  contract: number; // 0-100 (45% weight)
  holders: number; // 0-100 (35% weight)
  priceAction: number; // 0-100 (20% weight)
  label: "Buyable" | "Buyable with Conditions" | "Not Advised" | "Do Not Buy";
}

export interface PriceStructureMetrics {
  candlesCount: number;
  drawdown24hPct: number | null;
  worstCandlePct: number | null;
  volumeCollapseRatio: number | null;
}

export interface Mandate {
  minLiquidityUsd: number; // below => VETO
  warnLiquidityUsd: number; // below => CAUTION
  warnSlippagePct: number; // above => CAUTION
  maxSlippagePct: number; // above => VETO
  minPoolAgeHours: number; // younger => CAUTION
  maxTop10HolderPct: number; // above => CAUTION (LP-adjusted)
  maxPositionPct: number; // % of wallet value; above => VETO (only with wallet)
  minGtScore: number; // below => CAUTION
  vetoFreezeAuthority: boolean;
  cautionMintAuthority: boolean;
}

export const DEFAULT_MANDATE: Mandate = {
  minLiquidityUsd: 30_000,
  warnLiquidityUsd: 100_000,
  warnSlippagePct: 2,
  maxSlippagePct: 5,
  minPoolAgeHours: 24,
  maxTop10HolderPct: 50,
  maxPositionPct: 15,
  minGtScore: 40,
  vetoFreezeAuthority: true,
  cautionMintAuthority: true,
};

export interface TradeIntent {
  token: string; // ticker, name or mint address
  side: Side;
  sizeUsd: number;
  wallet?: string; // optional Solana address (read-only)
  rationale?: string; // the agent's own reason (recorded, never trusted)
}

export interface ResolvedToken {
  mint: string;
  symbol: string;
  name: string;
  coingeckoCoinId: string | null;
  imageUrl: string | null;
  input: string;
  method: "mint" | "search";
  isRwa: boolean;
  rwaLabel?: string | null;
  assetTier?: AssetTier;
  assetTierLabel?: string;
  categories: string[];
  /** Other mints using the same ticker, ranked by liquidity. */
  lookalikes: Array<{ mint: string; symbol: string; name: string; liquidityUsd: number }>;
}

export interface MarketSnapshot {
  priceUsd: number | null;
  pool: {
    address: string;
    name: string;
    dex: string;
    reserveUsd: number;
    volume24hUsd: number;
    priceChange24hPct: number;
    createdAt: string | null;
    txns24h: { buys: number; sells: number };
  } | null;
  totalLiquidityUsd: number;
  poolCount: number;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  security: {
    gtScore: number | null;
    mintAuthority: "yes" | "no" | null;
    freezeAuthority: "yes" | "no" | null;
    isHoneypot: boolean | null;
    developerHoldingPct: number | null;
    holdersCount: number | null;
    rawTop10Pct: number | null;
    lpAdjustedTop10Pct: number | null;
    excludedLpHolders: number;
  };
  slippage: {
    estimatedPct: number | null;
    model: "constant-product-estimate";
    sizeUsd: number;
  };
  smartMoney: {
    topTradersCount: number;
    profitableTraders: number;
    exitedPct: number | null;
    status: "accumulating" | "mixed" | "exited" | "unavailable";
  } | null;
  wallet: {
    address: string;
    totalValueUsd: number;
    positionPct: number;
    realizedPnlUsd?: number | null;
    unrealizedPnlUsd?: number | null;
  } | null;
  liquidityFlow?: {
    adds24hUsd: number;
    removes24hUsd: number;
    netFlow24hUsd: number;
    removes60mUsd: number;
    addCount: number;
    removeCount: number;
    latestEventAt: string | null;
  } | null;
  holdersTrend?: {
    startHolders: number;
    endHolders: number;
    changePct: number;
    points: number;
    days: string;
  } | null;
  assetTier?: AssetTier;
  safetyScore?: SafetyScoreBreakdown | null;
  priceStructure?: PriceStructureMetrics | null;
  executionAdvisory?: string | null;
}

export interface RuleResult {
  id: string; // R1..R13
  name: string;
  status: RuleStatus;
  observed: string;
  threshold: string;
  detail: string;
  sources: SourceRef[];
}

export interface MemoryCitation {
  id: string;
  text: string;
  scope: "agent" | "global";
  receiptHash?: string | null;
  severity?: string | null;
  backend: "mem0" | "local";
}

export interface NewsContextItem {
  title: string;
  url: string;
  publishedAt: string;
  source: string;
}

export interface Mem0DecisionLink {
  id: string | null;
  scope: "agent" | "global";
  backend: "mem0" | "local";
  writtenAt: string;
  error?: string | null;
}

export interface Mem0Verification {
  recorded: boolean;
  matched: boolean;
  memoryId: string | null;
  backend: "mem0" | "local";
  detail: string;
}

export interface Receipt {
  id: string; // vsl_r_<seq>_<hash8>
  seq: number;
  version: 1;
  agentId: string;
  ownerId: string | null;
  createdAt: string;
  solana: { slot: number | null; rpc: string; fetchedAt: string | null };
  intent: TradeIntent;
  token: ResolvedToken | null;
  snapshot: MarketSnapshot | null;
  mandate: Mandate;
  rules: RuleResult[];
  memories: MemoryCitation[];
  verdict: Verdict;
  reasons: string[]; // deterministic reasons
  explanation: string; // LLM wording (cannot change verdict)
  apiTraces?: ApiTrace[];
  newsContext?: NewsContextItem[];
  prevHash: string;
  hash: string;
  mem0Decision?: Mem0DecisionLink | null;
  anchor?: { txSignature: string; anchoredAt: string } | null;
}

/** What an agent later reports it did with a verdict. Stored outside the hash. */
export interface ExecutionReport {
  receiptId: string;
  action: "executed" | "skipped";
  txSignature?: string;
  reportedAt: string;
  mem0MemoryId?: string | null;
  mem0Backend?: "mem0" | "local";
}

export type SignalOutcome = "OPEN" | "TARGET_HIT" | "STOP_HIT" | "EXPIRED" | "DEAD_POOL";

export interface Signal {
  id: string;
  receiptId: string;
  agentId: string;
  ownerId: string | null;
  mint: string;
  symbol: string;
  pool: string;
  direction: "LONG";
  entry: number;
  target: number;
  stop: number;
  createdAt: string;
  settleAt: string;
  thesis: string;
  outcome: SignalOutcome;
  settledAt?: string;
  exitPrice?: number;
  pnlPct?: number;
  settlementNote?: string;
  settlementSource?: SourceRef;
  postMortem?: string;
  memoryId?: string | null;
}

export type AgentKind = "autonomous" | "mcp" | "copy-guard";

export interface Agent {
  id: string;
  ownerId: string;
  name: string;
  kind: AgentKind | "bot" | "human";
  apiKeyHash: string | null;
  apiKeyPrefix: string | null;
  mandate: Mandate;
  createdAt: string;
}

export interface Reputation {
  agentId: string;
  checks: number;
  approve: number;
  caution: number;
  veto: number;
  executionsReported: number;
  breaches: number; // executed on VETO
  signals: number;
  settled: number;
  wins: number;
  losses: number;
  winRate: number | null;
  avgPnlPct: number | null;
  score: number; // 0-100
}

export type ReplayClassification =
  | "POLICY_FOLLOWED_MARKET_MOVE"
  | "POLICY_BREACH_IGNORED_VETO"
  | "PREVENTED_LOSS_VETO"
  | "DATA_TAMPERED"
  | "POLICY_FOLLOWED_WIN"
  | "APPROVED_IN_PROGRESS";

export interface OnChainTradeAudit {
  checked: boolean;
  wallet: string | null;
  matchedTradesCount: number;
  tradedAfterReceipt: boolean;
  breachDetectedOnChain: boolean;
  latestTxHash: string | null;
  totalVolumeUsd: number;
  detail: string;
  source?: SourceRef;
}

export interface DisputeReplayResult {
  receiptId: string;
  hashValid: boolean;
  computedHash: string;
  storedHash: string;
  chainValid: boolean;
  classification: ReplayClassification;
  summary: string;
  timeline: Array<{
    step: string;
    status: "ok" | "warn" | "fail";
    detail: string;
    timestamp?: string;
  }>;
  newsContext: NewsContextItem[];
  signal: Signal | null;
  executionReport: ExecutionReport | null;
  onChainAudit?: OnChainTradeAudit | null;
  mem0Verification?: Mem0Verification;
}

export interface RadarPool {
  address: string;
  name: string;
  dex: string;
  baseMint: string;
  baseSymbol: string;
  baseName: string;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number;
  priceChange1hPct: number;
  createdAt: string | null;
  ageHours: number | null;
  quickVerdict: Verdict;
  quickFlags: string[];
  isRwa?: boolean;
}

export interface TokenSearchItem {
  mint: string;
  symbol: string;
  quoteSymbol: string;
  name: string;
  imageUrl: string | null;
  dex: string;
  poolAddress: string;
  priceUsd: number | null;
  reserveUsd: number;
  volume24hUsd: number;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  priceChange24hPct: number | null;
  createdAt: string | null;
  ageHours: number | null;
}
