"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  SlidersHorizontal,
  Wallet,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from "lucide-react";
import { GlassCard } from "@/components/GlassCard";
import { ReceiptView } from "@/components/arbiter/ReceiptView";
import { connectPhantomReadOnly } from "@/lib/client/phantom";
import { DEFAULT_MANDATE, type Agent, type Mandate, type Receipt, type Side } from "@/lib/arbiter/types";
import { cn, formatUsd } from "@/lib/utils";

const QUICK_TOKENS = [
  { label: "JUP", value: "JUP" },
  { label: "BONK", value: "BONK" },
  { label: "WIF", value: "WIF" },
  { label: "SOL", value: "SOL" },
  { label: "TSLAx (RWA)", value: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB" },
];

function ArbiterConsoleInner() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") || "JUP";

  const [token, setToken] = React.useState(initialToken);
  const [side, setSide] = React.useState<Side>("buy");
  const [sizeUsd, setSizeUsd] = React.useState("1000");
  const [wallet, setWallet] = React.useState("");
  const [rationale, setRationale] = React.useState("");
  const [agents, setAgents] = React.useState<Agent[]>([]);
  const [agentId, setAgentId] = React.useState("");
  const [showMandate, setShowMandate] = React.useState(false);
  const [mandate, setMandate] = React.useState<Mandate>(DEFAULT_MANDATE);

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<Receipt | null>(null);
  const [walletMsg, setWalletMsg] = React.useState<string | null>(null);
  const [publishing, setPublishing] = React.useState(false);
  const [signalNotice, setSignalNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    const qTok = searchParams.get("token");
    if (qTok) setToken(qTok);
  }, [searchParams]);

  React.useEffect(() => {
    fetch("/api/v1/agents")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.agents?.length) {
          setAgents(d.agents);
          setAgentId(d.agents[0].id);
          setMandate(d.agents[0].mandate || DEFAULT_MANDATE);
        }
      })
      .catch(() => null);
  }, []);

  const handleConnectPhantom = async () => {
    setWalletMsg(null);
    const res = await connectPhantomReadOnly();
    if (res.address) {
      setWallet(res.address);
      setWalletMsg("Connected read-only via Phantom");
    } else if (res.error) {
      setWalletMsg(res.error);
    }
  };

  const runCheck = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!token.trim() || loading) return;
    setLoading(true);
    setError(null);
    setSignalNotice(null);
    try {
      const res = await fetch("/api/v1/arbiter/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: token.trim(),
          side,
          sizeUsd: Number(sizeUsd) || 1000,
          wallet: wallet.trim() || undefined,
          rationale: rationale.trim() || undefined,
          agentId: agentId || undefined,
          mandate,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.receipt) {
        setError(data.error || "Failed to run arbiter check");
      } else {
        setReceipt(data.receipt);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setLoading(false);
    }
  };

  const handlePublishSignal = async (r: Receipt) => {
    setPublishing(true);
    setSignalNotice(null);
    try {
      const res = await fetch("/api/v1/signals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receiptId: r.id,
          targetPct: 8,
          stopPct: 5,
          thesis: r.intent.rationale || r.explanation,
          agentId: r.agentId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSignalNotice(data.error || "Could not publish signal");
      } else {
        setSignalNotice(
          `Signal ${data.signal.id} locked at ${formatUsd(data.signal.entry)}. View it in Verified Signals.`
        );
      }
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight flex items-center gap-2">
            <ShieldCheck className="size-6 text-electric" />
            <span>Arbiter Console</span>
          </h1>
          <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
            Evaluate any Solana trade intent against live CoinGecko data, deterministic risk rules, and Mem0 history.
          </p>
        </div>
      </div>

      {/* Intent Form */}
      <GlassCard className="p-4 sm:p-5 space-y-4">
        <form onSubmit={runCheck} className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-fg-3">Quick tokens:</span>
            {QUICK_TOKENS.map((qt) => (
              <button
                key={qt.label}
                type="button"
                onClick={() => setToken(qt.value)}
                className={cn(
                  "rounded-full px-3 py-1 text-[11px] font-medium border transition-colors cursor-pointer",
                  token === qt.value
                    ? "bg-electric/20 border-electric text-white"
                    : "bg-white/[0.04] border-white/10 text-fg-2 hover:text-white"
                )}
              >
                {qt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-[11px] text-fg-3 mb-1">Solana Ticker or Mint Address</label>
              <input
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="JUP, BONK, or Solana mint..."
                className="w-full h-10 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-white placeholder:text-fg-3 outline-none focus:border-electric"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] text-fg-3 mb-1">Side</label>
              <select
                value={side}
                onChange={(e) => setSide(e.target.value as Side)}
                className="w-full h-10 rounded-xl border border-white/10 bg-[#0D1224] px-3 text-sm text-white outline-none focus:border-electric"
              >
                <option value="buy">BUY</option>
                <option value="sell">SELL</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] text-fg-3 mb-1">Size (USD)</label>
              <input
                type="number"
                min="1"
                value={sizeUsd}
                onChange={(e) => setSizeUsd(e.target.value)}
                className="w-full h-10 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-white outline-none focus:border-electric num"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] text-fg-3 mb-1">Agent Identity</label>
              <select
                value={agentId}
                onChange={(e) => {
                  const id = e.target.value;
                  setAgentId(id);
                  const found = agents.find((a) => a.id === id);
                  if (found) setMandate(found.mandate);
                }}
                className="w-full h-10 rounded-xl border border-white/10 bg-[#0D1224] px-3 text-sm text-white outline-none focus:border-electric"
              >
                {agents.length === 0 ? (
                  <option value="">Default Agent</option>
                ) : (
                  agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.kind})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-6">
              <label className="block text-[11px] text-fg-3 mb-1">
                Optional Solana Wallet Address (read-only for R9 position cap)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={wallet}
                  onChange={(e) => setWallet(e.target.value)}
                  placeholder="Paste Solana address or connect Phantom..."
                  className="flex-1 h-10 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs text-white placeholder:text-fg-3 outline-none focus:border-electric font-mono"
                />
                <button
                  type="button"
                  onClick={handleConnectPhantom}
                  className="glass-pill inline-flex items-center gap-1.5 rounded-xl px-3 h-10 text-xs text-white hover:bg-white/10 shrink-0 cursor-pointer"
                >
                  <Wallet className="size-3.5 text-purple-400" />
                  <span>Phantom</span>
                </button>
              </div>
              {walletMsg && <p className="text-[11px] text-fg-2 mt-1">{walletMsg}</p>}
            </div>

            <div className="sm:col-span-6">
              <label className="block text-[11px] text-fg-3 mb-1">Agent / Trade Rationale (Optional)</label>
              <input
                type="text"
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="e.g. Breakout above 4H range on rising DEX volume"
                className="w-full h-10 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs text-white placeholder:text-fg-3 outline-none focus:border-electric"
              />
            </div>
          </div>

          {/* Collapsible Live Mandate Sliders */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.02]">
            <button
              type="button"
              onClick={() => setShowMandate((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium text-fg-2 hover:text-white cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="size-3.5 text-electric" />
                Live Mandate Thresholds (Adjust &amp; Re-run)
              </span>
              {showMandate ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            </button>

            {showMandate && (
              <div className="border-t border-white/10 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-fg-2">Min Liquidity</span>
                    <span className="text-white num">{formatUsd(mandate.minLiquidityUsd, { compact: true })}</span>
                  </div>
                  <input
                    type="range"
                    min={10000}
                    max={500000}
                    step={10000}
                    value={mandate.minLiquidityUsd}
                    onChange={(e) =>
                      setMandate((m) => ({ ...m, minLiquidityUsd: Number(e.target.value) }))
                    }
                    className="w-full accent-[#2F6BFF]"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-fg-2">Max Slippage</span>
                    <span className="text-white num">{mandate.maxSlippagePct}%</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={15}
                    step={0.5}
                    value={mandate.maxSlippagePct}
                    onChange={(e) =>
                      setMandate((m) => ({ ...m, maxSlippagePct: Number(e.target.value) }))
                    }
                    className="w-full accent-[#2F6BFF]"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-fg-2">Max Top-10 Holders</span>
                    <span className="text-white num">{mandate.maxTop10HolderPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={90}
                    step={5}
                    value={mandate.maxTop10HolderPct}
                    onChange={(e) =>
                      setMandate((m) => ({ ...m, maxTop10HolderPct: Number(e.target.value) }))
                    }
                    className="w-full accent-[#2F6BFF]"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-fg-2">Max Wallet Position</span>
                    <span className="text-white num">{mandate.maxPositionPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={50}
                    step={5}
                    value={mandate.maxPositionPct}
                    onChange={(e) =>
                      setMandate((m) => ({ ...m, maxPositionPct: Number(e.target.value) }))
                    }
                    className="w-full accent-[#2F6BFF]"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-fg-3">
              Every verdict emits a chained SHA-256 receipt stamped with live Solana slot. Data by Coingecko API.
            </span>
            <button
              type="submit"
              disabled={loading}
              className="btn-primary inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {loading ? <RefreshCw className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
              <span>{loading ? "Evaluating Rules..." : "Run Arbiter Check"}</span>
            </button>
          </div>
        </form>
      </GlassCard>

      {error && (
        <div className="rounded-2xl border border-coral/35 bg-coral/10 px-4 py-3 text-xs text-coral">
          {error}
        </div>
      )}

      {signalNotice && (
        <div className="rounded-2xl border border-mint/35 bg-mint/10 px-4 py-3 text-xs text-mint">
          {signalNotice}
        </div>
      )}

      {receipt && (
        <ReceiptView
          receipt={receipt}
          onPublishSignal={handlePublishSignal}
          publishing={publishing}
        />
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <React.Suspense
      fallback={
        <div className="py-12 text-center text-xs text-fg-2">Loading Arbiter Console…</div>
      }
    >
      <ArbiterConsoleInner />
    </React.Suspense>
  );
}
