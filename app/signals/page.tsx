"use client";

import * as React from "react";
import Link from "next/link";
import { Terminal, RefreshCw, CheckCircle2, XOctagon, Clock, Plus, Sparkles } from "lucide-react";
import { CandlestickChart } from "@/components/cards/CandlestickChart";
import { TokenSearchStrip } from "@/components/arbiter/TokenTradeBar";
import { formatUsd, formatPct, cn } from "@/lib/utils";
import { timeAgo } from "@/lib/time";
import type { Agent, Signal } from "@/lib/arbiter/types";

interface GeneratedSignalDraft {
  token: string;
  symbol: string;
  mint: string;
  priceUsd: number;
  targetPct: number;
  stopPct: number;
  riskReward: number;
  strategy: string;
  thesis: string;
  indicators: {
    rsi14: number | null;
    emaTrend: "BULLISH" | "BEARISH" | "NEUTRAL";
    vwapDiffPct: number | null;
    atr14Pct: number | null;
    buyRatioPct: number | null;
    holders7dChangePct: number | null;
    smartMoneyStatus: string;
    mem0WarningsCount: number;
  };
}

export default function AgentCallsPage() {
  const [signals, setSignals] = React.useState<Signal[]>([]);
  const [selected, setSelected] = React.useState<Signal | null>(null);
  const [agents, setAgents] = React.useState<Agent[]>([]);
  const [agentId, setAgentId] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [settlingId, setSettlingId] = React.useState<string | null>(null);

  const [token, setToken] = React.useState("JUP");
  const [targetPct, setTargetPct] = React.useState("8");
  const [stopPct, setStopPct] = React.useState("5");
  const [thesis, setThesis] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [generating, setGenerating] = React.useState(false);
  const [aiDraft, setAiDraft] = React.useState<GeneratedSignalDraft | null>(null);
  const [formMsg, setFormMsg] = React.useState<{ ok: boolean; text: string } | null>(null);

  const loadSignals = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/signals", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list: Signal[] = data.signals || [];
        setSignals(list);
        setSelected((prev) =>
          prev ? list.find((s) => s.id === prev.id) || list[0] || null : list[0] || null
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadSignals();
    fetch("/api/v1/agents", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.agents?.length) {
          setAgents(d.agents);
          setAgentId(d.agents[0].id);
        }
      })
      .catch(() => null);
  }, [loadSignals]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim() || !thesis.trim() || creating) return;
    setCreating(true);
    setFormMsg(null);
    try {
      const res = await fetch("/api/v1/signals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: token.trim(),
          targetPct: Number(targetPct) || 8,
          stopPct: Number(stopPct) || 5,
          thesis: thesis.trim(),
          agentId: agentId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormMsg({
          ok: false,
          text: data.error || "Agent call rejected by Versal Arbiter",
        });
      } else {
        setFormMsg({
          ok: true,
          text: `Agent call ${data.signal.id} logged (Receipt ${data.receipt.id}, verdict ${data.receipt.verdict}).`,
        });
        setThesis("");
        setAiDraft(null);
        await loadSignals();
      }
    } finally {
      setCreating(false);
    }
  };

  const handleGenerateAiSignal = async () => {
    if (!token.trim() || generating) return;
    setGenerating(true);
    setFormMsg(null);
    try {
      const res = await fetch("/api/v1/signals/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.signalDraft) {
        setFormMsg({
          ok: false,
          text: data.error || "Could not synthesize AI signal from live pool data",
        });
      } else {
        const draft = data.signalDraft as GeneratedSignalDraft;
        setAiDraft(draft);
        setTargetPct(String(draft.targetPct));
        setStopPct(String(draft.stopPct));
        setThesis(draft.thesis);
      }
    } catch (err) {
      setFormMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Network error generating signal",
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSettle = async (signalId: string) => {
    setSettlingId(signalId);
    try {
      const res = await fetch(`/api/v1/signals/${signalId}/settle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      if (res.ok) {
        await loadSignals();
      }
    } finally {
      setSettlingId(null);
    }
  };

  return (
    <div className="space-y-5 max-w-[1200px]">
      <div>
        <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-fg-3">
          [ AUTONOMOUS EXECUTION TRACKING ]
        </div>
        <h1 className="text-2xl font-medium text-white tracking-tight mt-0.5 flex items-center gap-2">
          <Terminal className="size-5 text-mint" strokeWidth={1.75} />
          <span>Agent Calls</span>
        </h1>
        <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
          Every AI agent trade call must pass the Versal Arbiter first, then settles against 24h CoinGecko pool OHLCV candles to update agent win rate and write Mem0 post-mortems.
        </p>
      </div>

      {/* Create Arbiter-Gated Agent Call */}
      <div className="terminal-panel overflow-visible p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <div className="font-mono text-[11px] uppercase tracking-wider font-semibold text-white">
              Log Arbiter-Gated 24h LONG Agent Call
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] text-fg-3">
              <span className="text-white/80">1. Search Solana token</span>
              <span>→</span>
              <span className="text-mint">2. Click &ldquo;Generate AI Signal&rdquo;</span>
              <span>→</span>
              <span>3. Click &ldquo;Log Call&rdquo; &amp; settle on 24h OHLCV</span>
            </div>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateAiSignal}
            className="glass-pill rounded-lg px-3 py-1.5 font-mono text-[11px] font-medium text-mint border-mint/30 hover:bg-mint/10 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className={cn("size-3.5", generating && "animate-spin")} />
            <span>{generating ? "Analyzing 48h OHLCV..." : "Generate AI Signal"}</span>
          </button>
        </div>

        <form onSubmit={handleCreate} className="space-y-4">
          <TokenSearchStrip
            token={token}
            onTokenChange={(next) => {
              setToken(next);
              setAiDraft(null);
            }}
          />

          {aiDraft && (
            <div className="rounded-xl border border-white/[0.08] bg-[#08090B] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px]">
                  <span className="rounded border border-mint/35 bg-mint/10 px-2 py-0.5 text-mint font-semibold uppercase">
                    {aiDraft.strategy}
                  </span>
                  <span className="text-white font-semibold num">
                    R:R {aiDraft.riskReward}x
                  </span>
                  <span className="text-fg-3">
                    ({aiDraft.symbol} @ {formatUsd(aiDraft.priceUsd)})
                  </span>
                </div>
                {aiDraft.indicators.mem0WarningsCount > 0 && (
                  <span className="rounded border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                    {aiDraft.indicators.mem0WarningsCount} Mem0 Risk Flag
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-1 border-t border-white/[0.06] font-mono text-[11px]">
                <div className="min-w-0">
                  <div className="text-[9.5px] uppercase text-fg-3">RSI-14</div>
                  <div className="text-white font-medium num">
                    {aiDraft.indicators.rsi14 ?? "—"}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[9.5px] uppercase text-fg-3">EMA 9/21</div>
                  <div
                    className={cn(
                      "font-medium",
                      aiDraft.indicators.emaTrend === "BULLISH"
                        ? "text-emerald-300"
                        : aiDraft.indicators.emaTrend === "BEARISH"
                        ? "text-rose-300"
                        : "text-fg-2"
                    )}
                  >
                    {aiDraft.indicators.emaTrend}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[9.5px] uppercase text-fg-3">vs 24h VWAP</div>
                  <div
                    className={cn(
                      "font-medium num",
                      aiDraft.indicators.vwapDiffPct === null
                        ? "text-fg-2"
                        : aiDraft.indicators.vwapDiffPct >= 0
                        ? "text-emerald-300"
                        : "text-rose-300"
                    )}
                  >
                    {formatPct(aiDraft.indicators.vwapDiffPct)}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[9.5px] uppercase text-fg-3">ATR-14 Vol</div>
                  <div className="text-white font-medium num">
                    {aiDraft.indicators.atr14Pct !== null
                      ? `${aiDraft.indicators.atr14Pct}%`
                      : "—"}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[9.5px] uppercase text-fg-3">Buy Flow</div>
                  <div className="text-white font-medium num">
                    {aiDraft.indicators.buyRatioPct !== null
                      ? `${aiDraft.indicators.buyRatioPct}%`
                      : "—"}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[9.5px] uppercase text-fg-3">7d Holders</div>
                  <div
                    className={cn(
                      "font-medium num",
                      aiDraft.indicators.holders7dChangePct === null
                        ? "text-fg-2"
                        : aiDraft.indicators.holders7dChangePct >= 0
                        ? "text-emerald-300"
                        : "text-rose-300"
                    )}
                  >
                    {formatPct(aiDraft.indicators.holders7dChangePct)}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-3 space-y-1.5 min-w-0">
              <label className="block font-mono text-[10.5px] uppercase tracking-wider text-fg-3 whitespace-nowrap truncate">
                Agent
              </label>
              <select
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
                className="terminal-input w-full h-9 rounded-lg px-2.5 text-xs font-mono outline-none truncate"
              >
                {agents.length === 0 ? (
                  <option value="">Default Agent</option>
                ) : (
                  agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block font-mono text-[10.5px] uppercase tracking-wider text-fg-3 whitespace-nowrap truncate">
                Target (+%)
              </label>
              <input
                type="number"
                min="1"
                value={targetPct}
                onChange={(e) => setTargetPct(e.target.value)}
                className="terminal-input w-full h-9 rounded-lg px-3 text-xs font-mono outline-none num"
              />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block font-mono text-[10.5px] uppercase tracking-wider text-fg-3 whitespace-nowrap truncate">
                Stop (-%)
              </label>
              <input
                type="number"
                min="1"
                value={stopPct}
                onChange={(e) => setStopPct(e.target.value)}
                className="terminal-input w-full h-9 rounded-lg px-3 text-xs font-mono outline-none num"
              />
            </div>
            <div className="sm:col-span-3 space-y-1.5 min-w-0">
              <label className="block font-mono text-[10.5px] uppercase tracking-wider text-fg-3 whitespace-nowrap truncate">
                Agent Thesis
              </label>
              <input
                type="text"
                value={thesis}
                onChange={(e) => setThesis(e.target.value)}
                placeholder="Volume above VWAP"
                className="terminal-input w-full h-9 rounded-lg px-3 text-xs placeholder:text-fg-3 outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={creating}
                className="btn-machined w-full h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="size-3.5" />
                <span>{creating ? "Checking..." : "Log Call"}</span>
              </button>
            </div>
          </div>
        </form>
        {formMsg && (
          <div
            className={cn(
              "rounded-xl px-3.5 py-2 font-mono text-xs border break-words [overflow-wrap:anywhere]",
              formMsg.ok
                ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                : "border-rose-400/35 bg-rose-500/10 text-rose-300"
            )}
          >
            {formMsg.text}
          </div>
        )}
      </div>

      {/* Candlestick OHLCV Chart */}
      <CandlestickChart
        token={selected?.mint || token || "JUP"}
        pool={selected?.pool}
        symbolLabel={selected?.symbol || (token.length <= 12 ? token.toUpperCase() : "TOKEN")}
        entryPrice={selected?.entry}
        targetPrice={selected?.target}
        stopPrice={selected?.stop}
      />

      {/* Agent Call Ledger */}
      <div className="terminal-panel overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.015]">
          <h2 className="font-mono text-xs uppercase tracking-wider font-semibold text-white">
            Agent Call Ledger ({signals.length})
          </h2>
          <button
            type="button"
            onClick={loadSignals}
            className="glass-pill inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-mono text-[11px] text-fg-2 hover:text-white cursor-pointer"
          >
            <RefreshCw className={cn("size-3", loading && "animate-spin")} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="p-4 sm:p-5">
          {signals.length === 0 ? (
            <p className="font-mono text-xs text-fg-3 py-8 text-center">
              No agent calls logged yet. Register one above, via MCP <code className="text-white">versal_register_signal</code>, or from the Arbiter Console.
            </p>
          ) : (
            <div className="space-y-3">
              {signals.map((s) => {
                const isSelected = selected?.id === s.id;
                return (
                  <div
                    key={s.id}
                    onClick={() => setSelected(s)}
                    className={cn(
                      "rounded-xl border p-4 transition-colors cursor-pointer space-y-2.5",
                      isSelected
                        ? "border-white/30 bg-white/[0.04]"
                        : "border-white/[0.08] bg-[#090B0F] hover:bg-white/[0.025]"
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap min-w-0 max-w-full">
                        <span className="text-sm font-semibold text-white">{s.symbol}</span>
                        <span className="rounded border border-white/10 bg-[#08090B] px-1.5 py-0.5 font-mono text-[10px] text-fg-2 max-w-full truncate">
                          {s.agentId}
                        </span>
                        <span className="rounded border border-emerald-400/30 bg-emerald-500/10 text-emerald-300 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold">
                          LONG
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-semibold border max-w-full break-words",
                            s.outcome === "TARGET_HIT"
                              ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
                              : s.outcome === "OPEN"
                              ? "border-sky-400/35 bg-sky-500/10 text-sky-300"
                              : "border-rose-400/35 bg-rose-500/10 text-rose-300"
                          )}
                        >
                          {s.outcome === "TARGET_HIT" ? (
                            <CheckCircle2 className="size-3 shrink-0" />
                          ) : s.outcome === "OPEN" ? (
                            <Clock className="size-3 shrink-0" />
                          ) : (
                            <XOctagon className="size-3 shrink-0" />
                          )}
                          <span className="num">
                            {s.outcome.replace("_", " ")}
                            {typeof s.pnlPct === "number"
                              ? ` (${s.pnlPct >= 0 ? "+" : ""}${s.pnlPct}%)`
                              : ""}
                          </span>
                        </span>
                        <span className="font-mono text-[11px] text-fg-3 shrink-0">
                          {timeAgo(s.createdAt)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
                        <Link
                          href={`/verify/${s.receiptId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="glass-pill rounded-lg px-2.5 py-1 font-mono text-[10px] text-white hover:bg-white/[0.08]"
                        >
                          Receipt {s.receiptId.slice(0, 12)}…
                        </Link>
                        {s.outcome === "OPEN" && (
                          <button
                            type="button"
                            disabled={settlingId === s.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSettle(s.id);
                            }}
                            className="btn-machined rounded-lg px-3 py-1 font-mono text-[10px] font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            {settlingId === s.id ? "Checking OHLCV..." : "Settle Now (OHLCV)"}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                      <div className="min-w-0">
                        <div className="text-[10px] text-fg-3">ENTRY</div>
                        <div className="text-white num font-medium truncate">
                          {formatUsd(s.entry)}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] text-fg-3">TARGET</div>
                        <div className="text-emerald-300 num font-medium truncate">
                          {formatUsd(s.target)}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] text-fg-3">STOP</div>
                        <div className="text-rose-300 num font-medium truncate">
                          {formatUsd(s.stop)}
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-fg-2 break-words [overflow-wrap:anywhere]">
                      {s.thesis}
                    </p>

                    {s.postMortem && (
                      <div className="rounded-lg border border-sky-400/25 bg-sky-500/10 p-2.5 text-[11px] text-white/90 break-words [overflow-wrap:anywhere]">
                        <strong className="font-mono text-sky-300">Mem0 Post-Mortem:</strong> {s.postMortem}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
