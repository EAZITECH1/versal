"use client";

import * as React from "react";
import Link from "next/link";
import { Terminal, RefreshCw, CheckCircle2, XOctagon, Clock, Plus } from "lucide-react";
import { GlassCard } from "@/components/GlassCard";
import { CandlestickChart } from "@/components/cards/CandlestickChart";
import { formatUsd, cn } from "@/lib/utils";
import { timeAgo } from "@/lib/time";
import type { Signal } from "@/lib/arbiter/types";

export default function SignalsPage() {
  const [signals, setSignals] = React.useState<Signal[]>([]);
  const [selected, setSelected] = React.useState<Signal | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [settlingId, setSettlingId] = React.useState<string | null>(null);

  // Quick arbiter-gated signal creation
  const [token, setToken] = React.useState("JUP");
  const [targetPct, setTargetPct] = React.useState("8");
  const [stopPct, setStopPct] = React.useState("5");
  const [thesis, setThesis] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [formMsg, setFormMsg] = React.useState<{ ok: boolean; text: string } | null>(null);

  const loadSignals = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/signals", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list: Signal[] = data.signals || [];
        setSignals(list);
        setSelected((prev) => (prev ? list.find((s) => s.id === prev.id) || list[0] || null : list[0] || null));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadSignals();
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
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormMsg({
          ok: false,
          text: data.error || "Signal rejected by Versal Arbiter",
        });
      } else {
        setFormMsg({
          ok: true,
          text: `Signal ${data.signal.id} published (Receipt ${data.receipt.id}, verdict ${data.receipt.verdict}).`,
        });
        setThesis("");
        await loadSignals();
      }
    } finally {
      setCreating(false);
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
    <div className="space-y-5 max-w-5xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight flex items-center gap-2">
          <Terminal className="size-6 text-electric" />
          <span>Verified Signals</span>
        </h1>
        <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
          Every signal must pass the Versal Arbiter first, then settles objectively against CoinGecko pool OHLCV candles and writes its post-mortem to Mem0.
        </p>
      </div>

      {/* Create Arbiter-Gated Signal */}
      <GlassCard className="p-4 sm:p-5 space-y-3">
        <div className="text-xs font-semibold text-white">Register Arbiter-Gated 24h LONG Signal</div>
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <label className="block text-[11px] text-fg-3 mb-1">Solana Token / Mint</label>
            <input
              type="text"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="w-full h-9 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs text-white outline-none focus:border-electric"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-fg-3 mb-1">Target (+%)</label>
            <input
              type="number"
              min="1"
              value={targetPct}
              onChange={(e) => setTargetPct(e.target.value)}
              className="w-full h-9 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs text-white outline-none focus:border-electric num"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-fg-3 mb-1">Stop (-%)</label>
            <input
              type="number"
              min="1"
              value={stopPct}
              onChange={(e) => setStopPct(e.target.value)}
              className="w-full h-9 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs text-white outline-none focus:border-electric num"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] text-fg-3 mb-1">Thesis</label>
            <input
              type="text"
              value={thesis}
              onChange={(e) => setThesis(e.target.value)}
              placeholder="Volume expansion above VWAP"
              className="w-full h-9 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs text-white placeholder:text-fg-3 outline-none focus:border-electric"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={creating}
              className="btn-primary w-full h-9 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="size-3.5" />
              <span>{creating ? "Checking..." : "Publish"}</span>
            </button>
          </div>
        </form>
        {formMsg && (
          <div
            className={cn(
              "rounded-xl px-3 py-2 text-xs border",
              formMsg.ok
                ? "border-mint/30 bg-mint/10 text-mint"
                : "border-coral/35 bg-coral/10 text-coral"
            )}
          >
            {formMsg.text}
          </div>
        )}
      </GlassCard>

      {/* Chart for Selected Signal or Default JUP */}
      <CandlestickChart
        token={selected?.mint || "JUP"}
        pool={selected?.pool}
        symbolLabel={selected?.symbol || "JUP"}
        entryPrice={selected?.entry}
        targetPrice={selected?.target}
        stopPrice={selected?.stop}
      />

      {/* Signal Ledger */}
      <GlassCard className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Signal Ledger ({signals.length})</h2>
          <button
            type="button"
            onClick={loadSignals}
            className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] text-fg-2 hover:text-white cursor-pointer"
          >
            <RefreshCw className={cn("size-3", loading && "animate-spin")} />
            <span>Refresh</span>
          </button>
        </div>

        {signals.length === 0 ? (
          <p className="text-xs text-fg-3 py-6 text-center">
            No verified signals yet. Publish one above or from the Arbiter Console.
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
                    "rounded-2xl border p-4 transition-colors cursor-pointer space-y-2.5",
                    isSelected
                      ? "border-electric/50 bg-electric/[0.06]"
                      : "border-white/10 bg-white/[0.02] hover:bg-white/[0.04]"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-white">{s.symbol}</span>
                      <span className="rounded-full bg-mint/15 text-mint px-2 py-0.5 text-[10px] font-semibold">
                        LONG
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold border",
                          s.outcome === "TARGET_HIT"
                            ? "border-mint/40 bg-mint/15 text-mint"
                            : s.outcome === "OPEN"
                            ? "border-electric/40 bg-electric/15 text-blue-300"
                            : "border-coral/40 bg-coral/15 text-coral"
                        )}
                      >
                        {s.outcome === "TARGET_HIT" ? (
                          <CheckCircle2 className="size-3" />
                        ) : s.outcome === "OPEN" ? (
                          <Clock className="size-3" />
                        ) : (
                          <XOctagon className="size-3" />
                        )}
                        {s.outcome.replace("_", " ")}
                        {typeof s.pnlPct === "number" ? ` (${s.pnlPct >= 0 ? "+" : ""}${s.pnlPct}%)` : ""}
                      </span>
                      <span className="text-[11px] text-fg-3">{timeAgo(s.createdAt)}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/verify/${s.receiptId}`}
                        onClick={(e) => e.stopPropagation()}
                        className="glass-pill rounded-full px-2.5 py-1 text-[10px] text-white hover:bg-white/10"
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
                          className="btn-primary rounded-full px-3 py-1 text-[10px] font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          {settlingId === s.id ? "Checking OHLCV..." : "Settle Now (OHLCV)"}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-fg-3">Entry: </span>
                      <span className="text-white num font-medium">{formatUsd(s.entry)}</span>
                    </div>
                    <div>
                      <span className="text-fg-3">Target: </span>
                      <span className="text-mint num font-medium">{formatUsd(s.target)}</span>
                    </div>
                    <div>
                      <span className="text-fg-3">Stop: </span>
                      <span className="text-coral num font-medium">{formatUsd(s.stop)}</span>
                    </div>
                  </div>

                  <p className="text-xs text-fg-2">{s.thesis}</p>

                  {s.postMortem && (
                    <div className="rounded-xl border border-purple-400/25 bg-purple-500/10 p-2.5 text-[11px] text-white/90">
                      <strong className="text-purple-300">Mem0 Post-Mortem:</strong> {s.postMortem}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
