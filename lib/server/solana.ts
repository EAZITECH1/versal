/**
 * Read-only Solana RPC helpers. Versal never holds private keys.
 *
 * Used for:
 *  1. Stamping every receipt with the live Solana Mainnet slot.
 *  2. Fallback mint/freeze authority & LP-adjusted holder concentration if CoinGecko
 *     top_holders is gated on a free key.
 *  3. Wallet balances (preferring CoinGecko /wallets/{address}/balances on Pro,
 *     falling back to Solana RPC + GeckoTerminal batch token pricing).
 */
import "server-only";
import {
  getSolanaTokenPrices,
  getWalletBalancesCG,
  getWalletPnlCG,
  SOL_MINT,
} from "@/lib/server/coingecko";
import type { ApiTrace, SourceRef } from "@/lib/arbiter/types";

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EH5LkWnDPvGW5HRiPvbZ";

export function rpcUrl(): string {
  return process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
}

export function rpcLabel(): string {
  try {
    return new URL(rpcUrl()).host;
  } catch {
    return "solana-rpc";
  }
}

async function rpc<T>(method: string, params: unknown[] = [], timeoutMs = 6000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(rpcUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      cache: "no-store",
      signal: controller.signal,
    });
    const json = await res.json();
    if (json.error) throw new Error(json.error.message || "Solana RPC error");
    return json.result as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function getCurrentSlot(): Promise<{
  slot: number | null;
  fetchedAt: string | null;
  trace: ApiTrace;
}> {
  const started = Date.now();
  try {
    const slot = await rpc<number>("getSlot", [{ commitment: "confirmed" }]);
    const fetchedAt = new Date().toISOString();
    return {
      slot,
      fetchedAt,
      trace: {
        provider: "solana-rpc",
        endpoint: `${rpcLabel()}#getSlot`,
        tier: "rpc",
        fetchedAt,
        status: 200,
        durationMs: Date.now() - started,
        summary: `Solana mainnet slot #${slot}`,
      },
    };
  } catch {
    const fetchedAt = new Date().toISOString();
    return {
      slot: null,
      fetchedAt: null,
      trace: {
        provider: "solana-rpc",
        endpoint: `${rpcLabel()}#getSlot`,
        tier: "rpc",
        fetchedAt,
        status: "error",
        durationMs: Date.now() - started,
        summary: "Solana slot unavailable",
      },
    };
  }
}

export function isLikelySolanaAddress(s: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s.trim());
}

export interface RpcTokenAudit {
  mintAuthority: "yes" | "no" | null;
  freezeAuthority: "yes" | "no" | null;
  largestAccounts: Array<{ address: string; uiAmount: number; percentage: number }>;
  trace: ApiTrace;
}

/**
 * Direct Solana RPC verification of mint/freeze authority & largest token accounts.
 * Used to verify authorities and compute LP-adjusted top-10 concentration when
 * CoinGecko Pro top_holders isn't available.
 */
export async function getMintAuditRpc(mint: string): Promise<RpcTokenAudit | null> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();
  try {
    const [accInfo, supplyRes, largestRes] = await Promise.all([
      rpc<{ value: any }>("getAccountInfo", [mint, { encoding: "jsonParsed" }]),
      rpc<{ value: { uiAmount: number | null } }>("getTokenSupply", [mint]).catch(() => ({ value: { uiAmount: null } })),
      rpc<{ value: Array<{ address: string; uiAmount: number | null }> }>("getTokenLargestAccounts", [mint]).catch(() => ({
        value: [],
      })),
    ]);

    const parsed = accInfo?.value?.data?.parsed?.info;
    const mintAuthority: "yes" | "no" | null = parsed ? (parsed.mintAuthority ? "yes" : "no") : null;
    const freezeAuthority: "yes" | "no" | null = parsed ? (parsed.freezeAuthority ? "yes" : "no") : null;
    const totalSupply = Number(supplyRes?.value?.uiAmount ?? 0);

    const largestAccounts = (largestRes?.value || []).map((a) => {
      const ui = Number(a.uiAmount ?? 0);
      const pct = totalSupply > 0 ? +((ui / totalSupply) * 100).toFixed(2) : 0;
      return { address: a.address, uiAmount: ui, percentage: pct };
    });

    return {
      mintAuthority,
      freezeAuthority,
      largestAccounts,
      trace: {
        provider: "solana-rpc",
        endpoint: `${rpcLabel()}#getAccountInfo+getTokenLargestAccounts`,
        tier: "rpc",
        fetchedAt,
        status: 200,
        durationMs: Date.now() - started,
        summary: `Verified mint=${mintAuthority ?? "?"} freeze=${freezeAuthority ?? "?"} (${largestAccounts.length} top accounts)`,
      },
    };
  } catch {
    return null;
  }
}

export interface WalletHolding {
  mint: string;
  symbol?: string;
  amount: number;
  priceUsd: number | null;
  valueUsd: number;
}

export interface WalletSnapshot {
  address: string;
  solBalance: number;
  holdings: WalletHolding[];
  totalValueUsd: number;
  realizedPnlUsd: number | null;
  unrealizedPnlUsd: number | null;
  sources: SourceRef[];
  traces: ApiTrace[];
}

/**
 * Read-only Solana wallet snapshot.
 * Uses CoinGecko Pro /onchain/wallets/{address}/balances + /pnl when available,
 * otherwise falls back to Solana RPC + CoinGecko/GeckoTerminal batch pricing.
 */
export async function getWalletSnapshot(address: string): Promise<WalletSnapshot> {
  const fetchedAt = new Date().toISOString();
  const [cgBalances, cgPnl] = await Promise.all([
    getWalletBalancesCG(address),
    getWalletPnlCG(address),
  ]);

  if (cgBalances && cgBalances.value.holdings.length > 0) {
    const traces: ApiTrace[] = [cgBalances.trace];
    const sources: SourceRef[] = [cgBalances.source];
    if (cgPnl) {
      traces.push(cgPnl.trace);
      sources.push(cgPnl.source);
    }
    const solRow = cgBalances.value.holdings.find((h) => h.mint === SOL_MINT || h.symbol.toUpperCase() === "SOL");
    return {
      address,
      solBalance: solRow?.amount || 0,
      holdings: cgBalances.value.holdings.map((h) => ({
        mint: h.mint,
        symbol: h.symbol,
        amount: h.amount,
        priceUsd: h.amount > 0 ? h.valueUsd / h.amount : null,
        valueUsd: h.valueUsd,
      })),
      totalValueUsd: cgBalances.value.totalValueUsd,
      realizedPnlUsd: cgPnl?.value.realizedPnlUsd ?? null,
      unrealizedPnlUsd: cgPnl?.value.unrealizedPnlUsd ?? null,
      sources,
      traces,
    };
  }

  const started = Date.now();
  const [lamports, legacy, t22] = await Promise.all([
    rpc<{ value: number }>("getBalance", [address, { commitment: "confirmed" }]),
    rpc<{ value: any[] }>("getTokenAccountsByOwner", [address, { programId: TOKEN_PROGRAM }, { encoding: "jsonParsed" }]).catch(
      () => ({ value: [] })
    ),
    rpc<{ value: any[] }>("getTokenAccountsByOwner", [address, { programId: TOKEN_2022_PROGRAM }, { encoding: "jsonParsed" }]).catch(
      () => ({ value: [] })
    ),
  ]);

  const amounts = new Map<string, number>();
  for (const acc of [...(legacy.value || []), ...(t22.value || [])]) {
    const info = acc?.account?.data?.parsed?.info;
    const mint: string | undefined = info?.mint;
    const ui = Number(info?.tokenAmount?.uiAmount ?? 0);
    if (mint && ui > 0) amounts.set(mint, (amounts.get(mint) || 0) + ui);
  }

  const solBalance = (lamports?.value || 0) / 1e9;
  const mints = [SOL_MINT, ...Array.from(amounts.entries()).sort((a, b) => b[1] - a[1]).map(([m]) => m)].slice(0, 30);
  const priced = await getSolanaTokenPrices(mints).catch(() => null);
  const prices = priced?.value || {};

  const holdings: WalletHolding[] = [];
  const solPrice = prices[SOL_MINT] ?? null;
  holdings.push({
    mint: SOL_MINT,
    symbol: "SOL",
    amount: solBalance,
    priceUsd: solPrice,
    valueUsd: solPrice ? solBalance * solPrice : 0,
  });
  for (const [mint, amount] of amounts) {
    const p = prices[mint] ?? null;
    holdings.push({ mint, amount, priceUsd: p, valueUsd: p ? amount * p : 0 });
  }
  holdings.sort((a, b) => b.valueUsd - a.valueUsd);
  const totalValueUsd = holdings.reduce((s, h) => s + h.valueUsd, 0);

  const sources: SourceRef[] = [
    { provider: "solana-rpc", endpoint: `${rpcLabel()}#getBalance+getTokenAccountsByOwner`, fetchedAt },
  ];
  const traces: ApiTrace[] = [
    {
      provider: "solana-rpc",
      endpoint: `${rpcLabel()}#getBalance+getTokenAccountsByOwner`,
      tier: "rpc",
      fetchedAt,
      status: 200,
      durationMs: Date.now() - started,
      summary: `SOL ${solBalance.toFixed(3)} + ${amounts.size} SPL accounts`,
    },
  ];
  if (priced) {
    sources.push(priced.source);
    traces.push(priced.trace);
  }
  if (cgPnl) {
    sources.push(cgPnl.source);
    traces.push(cgPnl.trace);
  }

  return {
    address,
    solBalance,
    holdings,
    totalValueUsd,
    realizedPnlUsd: cgPnl?.value.realizedPnlUsd ?? null,
    unrealizedPnlUsd: cgPnl?.value.unrealizedPnlUsd ?? null,
    sources,
    traces,
  };
}
