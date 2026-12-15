"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  SlidersHorizontal,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Check,
  Sparkles,
  X,
} from "lucide-react";
import { ReceiptView } from "@/components/arbiter/ReceiptView";
import { TokenSearchStrip, TradeAmountCard } from "@/components/arbiter/TokenTradeBar";
import { VerdictBadge } from "@/components/arbiter/VerdictBadge";
import {
  DEFAULT_MANDATE,
  type Agent,
  type Mandate,
  type Receipt,
  type Side,
  type TokenSearchItem,
} from "@/lib/arbiter/types";
import { cn, formatUsd } from "@/lib/utils";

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

  const [status, setStatus] = React.useState<{
    coingecko?: { tier: string };
    mem0?: { configured: boolean; mode: string };
    solana?: { slot: number | null };
  } | null>(null);
  const [recentReceipts, setRecentReceipts] = React.useState<Receipt[]>([]);

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<Receipt | null>(null);
  const [savingMandate, setSavingMandate] = React.useState(false);
  const [mandateNotice, setMandateNotice] = React.useState<string | null>(null);
  const [publishing, setPublishing] = React.useState(false);
  const [signalNotice, setSignalNotice] = React.useState<string | null>(null);
  const [showQuickStart, setShowQuickStart] = React.useState(true);

  React.useEffect(() => {
    try {
      if (localStorage.getItem("versal_quickstart_hidden") === "1") {
        setShowQuickStart(false);
      }
    } catch {
      // ignore storage access issues
    }
  }, []);

  const dismissQuickStart = () => {
    setShowQuickStart(false);
    try {
      localStorage.setItem("versal_quickstart_hidden", "1");
    } catch {
      // ignore
    }
  };

  React.useEffect(() => {
    const qTok = searchParams.get("token");
    if (qTok) setToken(qTok);
  }, [searchParams]);

  React.useEffect(() => {
    fetch("/api/v1/agents", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.agents?.length) {
          setAgents(d.agents);
          setAgentId(d.agents[0].id);
          setMandate(d.agents[0].mandate || DEFAULT_MANDATE);
        }
      })
      .catch(() => null);

    fetch("/api/v1/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setStatus(d))
      .catch(() => null);

    fetch("/api/v1/receipts?limit=20", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.receipts) setRecentReceipts(d.receipts);
      })
      .catch(() => null);
  }, []);

  const saveMandateToAgent = async () => {
    if (!agentId || savingMandate) return;
    setSavingMandate(true);
    setMandateNotice(null);
    try {
      const res = await fetch(`/api/v1/agents/${encodeURIComponent(agentId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mandate }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMandateNotice(data.error || "Could not save mandate");
      } else {
        setAgents((prev) =>
          prev.map((a) => (a.id === agentId ? { ...a, mandate } : a))
        );
        const selectedAgent = agents.find((a) => a.id === agentId);
        setMandateNotice(`Saved mandate to ${selectedAgent?.name || agentId}`);
      }
    } finally {
      setSavingMandate(false);
    }
  };

  const executeCheck = async (overrides?: {
    token?: string;
    side?: Side;
    sizeUsd?: string;
    rationale?: string;
  }) => {
    const activeToken = (overrides?.token ?? token).trim();
    const activeSide = overrides?.side ?? side;
    const activeSize = Number(overrides?.sizeUsd ?? sizeUsd) || 1000;
    const activeRationale = (overrides?.rationale ?? rationale).trim();
    if (!activeToken || loading) return;

    setLoading(true);
    setError(null);
    setSignalNotice(null);
    try {
      const res = await fetch("/api/v1/arbiter/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: activeToken,
          side: activeSide,
          sizeUsd: activeSize,
          wallet: wallet.trim() || undefined,
          rationale: activeRationale || undefined,
          agentId: agentId || undefined,
          mandate,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.receipt) {
        setError(data.error || "Failed to run arbiter check");
      } else {
        setReceipt(data.receipt);
        setRecentReceipts((prev) => [data.receipt, ...prev.slice(0, 19)]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setLoading(false);
    }
  };

  const runCheck = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await executeCheck();
  };

  const runQuickDemo = async (
    demoToken: string,
    demoSizeUsd: string,
    demoRationale: string
  ) => {
    setToken(demoToken);
    setSide("buy");
    setSizeUsd(demoSizeUsd);
    setRationale(demoRationale);
    await executeCheck({
      token: demoToken,
      side: "buy",
      sizeUsd: demoSizeUsd,
      rationale: demoRationale,
    });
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
          `Agent Call ${data.signal.id} locked at ${formatUsd(data.signal.entry)}. View it in Agent Calls.`
        );
      }
    } finally {
      setPublishing(false);
    }
  };

  // Live summary derived from real receipts
  const approveCount = recentReceipts.filter((r) => r.verdict === "APPROVE").length;
  const vetoCount = recentReceipts.filter((r) => r.verdict === "VETO").length;
  const cautionCount = recentReceipts.filter((r) => r.verdict === "CAUTION").length;

  const anchorReceipt = receipt || recentReceipts[0] || null;
  const anchorPassed = anchorReceipt
    ? anchorReceipt.rules.filter((r) => r.status === "pass" || r.status === "skip").length
    : 13;
  const anchorTotal = anchorReceipt ? anchorReceipt.rules.length : 13;
  const anchorPct = Math.round((anchorPassed / Math.max(1, anchorTotal)) * 100);
  const filledTicks = Math.round((anchorPct / 100) * 30);

  const hydratedPreview = React.useMemo<Partial<TokenSearchItem> | null>(() => {
    if (!receipt?.token?.mint || !receipt.snapshot) return null;
    const pool = receipt.snapshot.pool;
    const createdAt = pool?.createdAt ?? null;
    const ms = createdAt ? Date.parse(createdAt) : NaN;
    const ageHours = Number.isFinite(ms)
      ? Number(((Date.now() - ms) / 3_600_000).toFixed(1))
      : null;
    const quoteRaw = pool?.name?.split("/")[1];
    const quoteSymbol = quoteRaw
      ? quoteRaw.replace(/\d+(\.\d+)?%/g, "").replace(/\s+/g, " ").trim() || "SOL"
      : "SOL";

    return {
      mint: receipt.token.mint,
      symbol: receipt.token.symbol,
      quoteSymbol,
      name: receipt.token.name,
      imageUrl: receipt.token.imageUrl,
      dex: pool?.dex || "solana",
      poolAddress: pool?.address || "",
      priceUsd: receipt.snapshot.priceUsd,
      reserveUsd: pool?.reserveUsd ?? receipt.snapshot.totalLiquidityUsd,
      volume24hUsd: pool?.volume24hUsd ?? 0,
      fdvUsd: receipt.snapshot.fdvUsd,
      marketCapUsd: receipt.snapshot.marketCapUsd,
      priceChange24hPct: pool?.priceChange24hPct ?? null,
      createdAt,
      ageHours,
    };
  }, [receipt]);

  return (
    <div className="space-y-5 max-w-[1200px]">
      {/* Overview Heading */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-medium text-white tracking-tight leading-tight">
            Overview
          </h1>
          <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
            Pre-trade policy telemetry across Solana pools, agent mandates, and Mem0 risk history.
          </p>
        </div>
        {anchorReceipt && (
          <div className="flex items-center gap-2 font-mono text-[11px] text-fg-2">
            <span className="text-fg-3">LATEST VERDICT:</span>
            <VerdictBadge verdict={anchorReceipt.verdict} />
          </div>
        )}
      </div>

      {/* First-Time Quick-Start 1-Click Live Demos */}
      {showQuickStart && (
        <div className="terminal-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-[#0D1015]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-mint font-semibold">
              <Sparkles className="size-3.5" />
              <span>Start Here · Try a 1-Click Live Check:</span>
            </span>
            <button
              type="button"
              disabled={loading}
              onClick={() => runQuickDemo("JUP", "1000", "Quick-start blue-chip safety check")}
              className="glass-pill rounded-full px-3 py-1 font-mono text-[11px] text-white hover:bg-white/[0.08] cursor-pointer disabled:opacity-50"
            >
              1. Safe Blue-Chip (JUP · $1K)
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                runQuickDemo(
                  "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
                  "1000",
                  "Quick-start tokenized RWA exemption check"
                )
              }
              className="glass-pill rounded-full px-3 py-1 font-mono text-[11px] text-white hover:bg-white/[0.08] cursor-pointer disabled:opacity-50"
            >
              2. Tokenized Stock RWA (TSLAx · $1K)
            </button>
            <Link
              href="/playground"
              className="glass-pill rounded-full px-3 py-1 font-mono text-[11px] text-rose-300 border-rose-400/25 hover:bg-rose-500/10"
            >
              3. Try Thin-Pool VETO Trap →
            </Link>
          </div>
          <button
            type="button"
            onClick={dismissQuickStart}
            aria-label="Dismiss quick-start guide"
            className="text-fg-3 hover:text-white p-1 cursor-pointer shrink-0"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* 4-Card AXON Machined KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Link href="/receipts" className="axon-card glass-interactive p-4 flex flex-col justify-between gap-4 group">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-3">
              VERIFIED RECEIPTS
            </div>
            <div className="mt-1.5 font-mono text-2xl font-medium text-white num">
              {recentReceipts.length}
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-[11px] text-fg-3 font-mono">
            <span className="num">
              {approveCount} OK · {cautionCount} WARN · {vetoCount} VETO
            </span>
            <span className="size-5 rounded border border-white/10 inline-flex items-center justify-center text-fg-2 group-hover:text-white group-hover:border-white/25 transition-colors">
              <ArrowRight className="size-3" />
            </span>
          </div>
        </Link>

        <Link href="/agents" className="axon-card glass-interactive p-4 flex flex-col justify-between gap-4 group">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-3">
              REGISTERED AGENTS
            </div>
            <div className="mt-1.5 font-mono text-2xl font-medium text-white num">
              {agents.length}
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-[11px] text-fg-3 font-mono">
            <span>Manage keys &amp; MCP</span>
            <span className="size-5 rounded border border-white/10 inline-flex items-center justify-center text-fg-2 group-hover:text-white group-hover:border-white/25 transition-colors">
              <ArrowRight className="size-3" />
            </span>
          </div>
        </Link>

        <Link href="/radar" className="axon-card glass-interactive p-4 flex flex-col justify-between gap-4 group">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-3">
              SOLANA MAINNET SLOT
            </div>
            <div className="mt-1.5 font-mono text-2xl font-medium text-white num">
              {status?.solana?.slot ? `#${status.solana.slot.toLocaleString()}` : "SYNCING"}
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-[11px] text-fg-3 font-mono">
            <span>CoinGecko: {(status?.coingecko?.tier || "pro").toUpperCase()}</span>
            <span className="size-5 rounded border border-white/10 inline-flex items-center justify-center text-fg-2 group-hover:text-white group-hover:border-white/25 transition-colors">
              <ArrowRight className="size-3" />
            </span>
          </div>
        </Link>

        <Link href="/memory" className="axon-card glass-interactive p-4 flex flex-col justify-between gap-4 group">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-3">
              MEM0 RISK ENGINE
            </div>
            <div className="mt-1.5 font-mono text-2xl font-medium text-mint uppercase">
              {status?.mem0?.mode === "mem0-cloud" ? "CLOUD LIVE" : "ACTIVE"}
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-[11px] text-fg-3 font-mono">
            <span>Rule R10 recall active</span>
            <span className="size-5 rounded border border-white/10 inline-flex items-center justify-center text-fg-2 group-hover:text-white group-hover:border-white/25 transition-colors">
              <ArrowRight className="size-3" />
            </span>
          </div>
        </Link>
      </div>

      {/* 12-Col Split: Taoscan Execution Ticket (8 cols) + AXON White Policy Regime Card (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left 8 Cols: Taoscan Execution Ticket */}
        <form
          onSubmit={runCheck}
          className="lg:col-span-8 min-w-0 terminal-panel overflow-visible flex flex-col justify-between"
        >
          {/* Ticket Top Bar */}
          <div className="rounded-t-2xl px-4 sm:px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 bg-white/[0.015]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-mint" strokeWidth={1.75} />
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-white">
                Pre-Trade Arbiter Ticket
              </span>
            </div>

            <span className="rounded-md border border-white/[0.08] bg-[#08090B] px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-wider text-fg-3">
              13 Rules · Live CoinGecko Pro
            </span>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {/* Search Command + Live Token Telemetry Strip */}
            <TokenSearchStrip
              token={token}
              onTokenChange={setToken}
              hydratedPreview={hydratedPreview}
            />

            {/* Buy / Sell & Amount Selector */}
            <TradeAmountCard
              side={side}
              onSideChange={setSide}
              sizeUsd={sizeUsd}
              onSizeUsdChange={setSizeUsd}
            />

            {/* Agent Identity, Vault & Rationale */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
              <div className="sm:col-span-4 space-y-1.5 min-w-0">
                <label className="block font-mono text-[10.5px] uppercase tracking-wider text-fg-3 whitespace-nowrap truncate">
                  Agent Identity
                </label>
                <select
                  value={agentId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setAgentId(id);
                    const found = agents.find((a) => a.id === id);
                    if (found) setMandate(found.mandate);
                  }}
                  className="terminal-input w-full h-10 rounded-lg px-3 pr-7 text-xs font-mono outline-none truncate"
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
                <p className="text-[10.5px] text-fg-3">Whose risk limits apply</p>
              </div>

              <div className="sm:col-span-4 space-y-1.5">
                <label className="block font-mono text-[10.5px] uppercase tracking-wider text-fg-3 whitespace-nowrap truncate">
                  Agent Vault (R9 Cap)
                </label>
                <input
                  type="text"
                  value={wallet}
                  onChange={(e) => setWallet(e.target.value)}
                  placeholder="Optional Solana public key..."
                  className="terminal-input w-full h-10 rounded-lg px-3 text-xs font-mono placeholder:text-fg-3 outline-none"
                />
                <p className="text-[10.5px] text-fg-3">Optional: enforces max wallet %</p>
              </div>

              <div className="sm:col-span-4 space-y-1.5">
                <label className="block font-mono text-[10.5px] uppercase tracking-wider text-fg-3 whitespace-nowrap truncate">
                  Execution Rationale
                </label>
                <input
                  type="text"
                  value={rationale}
                  onChange={(e) => setRationale(e.target.value)}
                  placeholder="Breakout above 4H DEX range"
                  className="terminal-input w-full h-10 rounded-lg px-3 text-xs placeholder:text-fg-3 outline-none"
                />
                <p className="text-[10.5px] text-fg-3">Recorded in signed receipt</p>
              </div>
            </div>

            {/* Collapsible Mandate Sliders */}
            <div className="rounded-xl border border-white/[0.08] bg-[#090B0F]">
              <button
                type="button"
                onClick={() => setShowMandate((v) => !v)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-wider text-fg-2 hover:text-white cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal className="size-3.5 text-mint" strokeWidth={1.75} />
                  <span>Live Mandate Thresholds (Adjust &amp; Re-run)</span>
                </span>
                {showMandate ? (
                  <ChevronUp className="size-3.5" />
                ) : (
                  <ChevronDown className="size-3.5" />
                )}
              </button>

              {showMandate && (
                <div className="border-t border-white/[0.08] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  <div>
                    <div className="flex justify-between mb-1.5 font-mono text-[11px]">
                      <span className="text-fg-2">Min Liquidity</span>
                      <span className="text-white num">
                        {formatUsd(mandate.minLiquidityUsd, { compact: true })}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10000}
                      max={500000}
                      step={10000}
                      value={mandate.minLiquidityUsd}
                      onChange={(e) =>
                        setMandate((m) => ({
                          ...m,
                          minLiquidityUsd: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#2DD4BF]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between mb-1.5 font-mono text-[11px]">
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
                        setMandate((m) => ({
                          ...m,
                          maxSlippagePct: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#2DD4BF]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between mb-1.5 font-mono text-[11px]">
                      <span className="text-fg-2">Max Top-10</span>
                      <span className="text-white num">{mandate.maxTop10HolderPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={90}
                      step={5}
                      value={mandate.maxTop10HolderPct}
                      onChange={(e) =>
                        setMandate((m) => ({
                          ...m,
                          maxTop10HolderPct: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#2DD4BF]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between mb-1.5 font-mono text-[11px]">
                      <span className="text-fg-2">Max Position</span>
                      <span className="text-white num">{mandate.maxPositionPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={50}
                      step={5}
                      value={mandate.maxPositionPct}
                      onChange={(e) =>
                        setMandate((m) => ({
                          ...m,
                          maxPositionPct: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#2DD4BF]"
                    />
                  </div>

                  {agentId && (
                    <div className="sm:col-span-2 lg:col-span-4 pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] text-fg-3">
                        {mandateNotice ? (
                          <span className="text-mint">{mandateNotice}</span>
                        ) : (
                          "Persist these thresholds to the selected AI agent profile."
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={saveMandateToAgent}
                        disabled={savingMandate}
                        className="glass-pill inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-[11px] font-medium text-white hover:bg-white/[0.08] cursor-pointer disabled:opacity-50"
                      >
                        <Check className="size-3 text-mint" />
                        <span>{savingMandate ? "Saving..." : "Save Mandate to Agent"}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Ticket Submit Bar */}
          <div className="rounded-b-2xl px-4 sm:px-5 py-3.5 border-t border-white/[0.08] bg-white/[0.015] flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[10.5px] text-fg-3">
              SHA-256 receipt + Solana slot · Data by Coingecko API
            </span>
            <button
              type="submit"
              disabled={loading}
              className="group btn-machined inline-flex items-center gap-2.5 rounded-full pl-5 pr-1.5 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              <span>{loading ? "Evaluating R1–R13..." : "Run Arbiter Check"}</span>
              <span className="size-6 rounded-full bg-[#090A0D] text-white inline-flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5">
                {loading ? (
                  <RefreshCw className="size-3 animate-spin" />
                ) : (
                  <ArrowRight className="size-3" strokeWidth={2} />
                )}
              </span>
            </button>
          </div>
        </form>

        {/* Right 4 Cols: Signature AXON Pure-White Policy Regime Anchor Card */}
        <div className="lg:col-span-4 min-w-0 axon-white-card p-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold tracking-tight text-[#090A0D]">
                  Policy Regime
                </span>
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#525866]">
                  {anchorReceipt ? anchorReceipt.token?.symbol || anchorReceipt.intent.token : "MANDATE"}
                </span>
              </div>
              <p className="text-[11px] text-[#525866] mt-0.5">
                Hard guardrails enforced before any bot swaps
              </p>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div className="font-mono text-3xl font-semibold tracking-tight text-[#090A0D] num">
                {anchorPassed}
                <span className="text-lg font-medium text-[#525866]">/{anchorTotal}</span>
              </div>
              <div className="font-mono text-base font-semibold text-[#090A0D] num">
                {anchorPct}%
              </div>
            </div>

            {/* 30-Bar AXON Segmented Vertical Tick Meter */}
            <div className="grid grid-cols-30 gap-[2px] h-7" aria-hidden="true">
              {Array.from({ length: 30 }).map((_, idx) => (
                <span
                  key={idx}
                  className={cn(
                    "rounded-[1.5px]",
                    idx < filledTicks ? "bg-[#090A0D]" : "bg-[#D5D9E0]"
                  )}
                />
              ))}
            </div>

            {/* 4 Tabular Mono Policy Threshold Rows */}
            <div className="space-y-2.5 pt-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#474D59]">
                  <span className="w-[2px] h-3.5 bg-[#090A0D] rounded-full" />
                  <span>Min Liquidity</span>
                </span>
                <span className="font-mono font-semibold text-[#090A0D] num">
                  {formatUsd(mandate.minLiquidityUsd, { compact: true })}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#474D59]">
                  <span className="w-[2px] h-3.5 bg-[#6E7585] rounded-full" />
                  <span>Max Slippage</span>
                </span>
                <span className="font-mono font-semibold text-[#090A0D] num">
                  {mandate.maxSlippagePct}%
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#474D59]">
                  <span className="w-[2px] h-3.5 bg-[#9AA1B0] rounded-full" />
                  <span>Max Top-10 Cap</span>
                </span>
                <span className="font-mono font-semibold text-[#090A0D] num">
                  {mandate.maxTop10HolderPct}%
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#474D59]">
                  <span className="w-[2px] h-3.5 bg-[#C5CAD4] rounded-full" />
                  <span>Max Wallet Cap</span>
                </span>
                <span className="font-mono font-semibold text-[#090A0D] num">
                  {mandate.maxPositionPct}%
                </span>
              </div>
            </div>
          </div>

          {anchorReceipt ? (
            <Link
              href={`/verify/${anchorReceipt.id}`}
              className="w-full rounded-xl bg-[#272A30] hover:bg-[#14161A] text-white py-2.5 px-4 text-xs font-medium text-center transition-colors"
            >
              Inspect Receipt {anchorReceipt.id.slice(0, 12)}…
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setShowMandate((v) => !v)}
              className="w-full rounded-xl bg-[#272A30] hover:bg-[#14161A] text-white py-2.5 px-4 text-xs font-medium text-center transition-colors cursor-pointer"
            >
              {showMandate ? "Hide Mandate Sliders" : "Tune Policy Regime"}
            </button>
          )}
        </div>
      </div>

      {/* Inline Loading Skeleton */}
      {loading && (
        <div className="terminal-panel p-5 space-y-3">
          <div className="flex justify-between">
            <div className="skeleton h-5 w-48 rounded" />
            <div className="skeleton h-5 w-24 rounded" />
          </div>
          <div className="skeleton h-16 w-full rounded-lg" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="skeleton h-14 rounded-lg" />
            <div className="skeleton h-14 rounded-lg" />
            <div className="skeleton h-14 rounded-lg" />
            <div className="skeleton h-14 rounded-lg" />
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-xs font-mono text-rose-300">
          {error}
        </div>
      )}

      {signalNotice && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3 text-xs font-mono text-emerald-300">
          {signalNotice}
        </div>
      )}

      {!loading && receipt ? (
        <ReceiptView
          receipt={receipt}
          onPublishSignal={handlePublishSignal}
          publishing={publishing}
        />
      ) : !loading && !error ? (
        <div className="terminal-panel p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] uppercase tracking-wider text-fg-3">
              [ HOW A PRE-TRADE CHECK WORKS ]
            </span>
            <Link
              href="/playground"
              className="font-mono text-[11px] text-mint hover:underline inline-flex items-center gap-1"
            >
              <span>Prefer guided scenarios? Try Agent Playground</span>
              <ArrowRight className="size-3" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-white/[0.07] bg-[#08090B] p-3.5 space-y-1">
              <div className="font-mono text-[10.5px] text-mint font-semibold">
                1. Pick Solana Token &amp; Size
              </div>
              <p className="text-fg-2 leading-relaxed">
                Search any Solana ticker or paste a mint address (`⌘K`), then enter USD or SOL trade size.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#08090B] p-3.5 space-y-1">
              <div className="font-mono text-[10.5px] text-white font-semibold">
                2. 13 Rules + Mem0 Audit
              </div>
              <p className="text-fg-2 leading-relaxed">
                Versal checks CoinGecko pool depth, slippage, mint/freeze flags, LP drains, and past Mem0 rugs.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#08090B] p-3.5 space-y-1">
              <div className="font-mono text-[10.5px] text-emerald-300 font-semibold">
                3. Verdict + SHA-256 Receipt
              </div>
              <p className="text-fg-2 leading-relaxed">
                Receive <strong className="text-white">APPROVE</strong>, <strong className="text-amber-300">CAUTION</strong>, or <strong className="text-rose-300">VETO</strong> with a verifiable receipt link.
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <React.Suspense
      fallback={
        <div className="space-y-4 max-w-[1200px]">
          <div className="skeleton h-8 w-44 rounded" />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
            <div className="skeleton h-28 rounded-2xl" />
            <div className="skeleton h-28 rounded-2xl" />
            <div className="skeleton h-28 rounded-2xl" />
            <div className="skeleton h-28 rounded-2xl" />
          </div>
        </div>
      }
    >
      <ArbiterConsoleInner />
    </React.Suspense>
  );
}
