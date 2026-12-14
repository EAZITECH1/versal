"use client";

import * as React from "react";
import { Play, RefreshCw, ShieldAlert, CheckCircle2, Sparkles, Building2 } from "lucide-react";
import { GlassCard } from "@/components/GlassCard";
import { ReceiptView } from "@/components/arbiter/ReceiptView";
import type { Receipt } from "@/lib/arbiter/types";

export default function PlaygroundPage() {
  const [running, setRunning] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<Receipt | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [stepNote, setStepNote] = React.useState<string | null>(null);

  const runScenario = async (id: string, fn: () => Promise<Receipt>) => {
    setRunning(id);
    setError(null);
    setStepNote(null);
    try {
      const r = await fn();
      setReceipt(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scenario failed");
    } finally {
      setRunning(null);
    }
  };

  const postCheck = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/v1/arbiter/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok || !data.receipt) throw new Error(data.error || "Check failed");
    return data.receipt as Receipt;
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight flex items-center gap-2">
          <Play className="size-6 text-electric" />
          <span>Agent Playground</span>
        </h1>
        <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
          Run live trading bot scenarios against real CoinGecko Pro data, Solana RPC, and Mem0 Cloud. Zero static or mock values.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <GlassCard className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-mint text-xs font-semibold">
            <CheckCircle2 className="size-4" />
            <span>Scenario 1 · Live Blue-Chip Check (JUP)</span>
          </div>
          <p className="text-xs text-fg-2">
            Bot proposes buying <strong>$1,000 of JUP</strong>. Evaluates live CoinGecko Pro pool depth, LP-adjusted holders, smart-money traders, and writes to Mem0 Cloud.
          </p>
          <button
            type="button"
            disabled={Boolean(running)}
            onClick={() =>
              runScenario("s1", () =>
                postCheck({
                  token: "JUP",
                  side: "buy",
                  sizeUsd: 1000,
                  agentId: "playground-bot",
                  rationale: "Live momentum check on JUP/SOL",
                })
              )
            }
            className="btn-primary rounded-full px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {running === "s1" ? <RefreshCw className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
            <span>Run Live Check</span>
          </button>
        </GlassCard>

        <GlassCard className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-coral text-xs font-semibold">
            <ShieldAlert className="size-4" />
            <span>Scenario 2 · Live Thin-Pool / Slippage Trap</span>
          </div>
          <p className="text-xs text-fg-2">
            Fetches a live newly launched Solana pool from CoinGecko and proposes a <strong>$25,000</strong> buy. Triggers real liquidity/slippage <strong>VETO</strong>.
          </p>
          <button
            type="button"
            disabled={Boolean(running)}
            onClick={() =>
              runScenario("s2", async () => {
                const radRes = await fetch("/api/v1/radar?tab=new");
                const rad = await radRes.json();
                const target = rad?.pools?.[0];
                if (!target?.baseMint) throw new Error("No live new Solana pool returned by CoinGecko");
                setStepNote(`Picked live new Solana pool: ${target.baseSymbol} (${target.baseMint})`);
                return postCheck({
                  token: target.baseMint,
                  side: "buy",
                  sizeUsd: 25000,
                  agentId: "playground-bot",
                  rationale: "Oversized entry on newly launched pool",
                });
              })
            }
            className="glass-pill border-coral/35 text-coral hover:bg-coral/10 rounded-full px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {running === "s2" ? <RefreshCw className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
            <span>Run Thin-Pool Trap</span>
          </button>
        </GlassCard>

        <GlassCard className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-blue-300 text-xs font-semibold">
            <Building2 className="size-4" />
            <span>Scenario 3 · Live Tokenized Stock RWA (TSLAx)</span>
          </div>
          <p className="text-xs text-fg-2">
            Checks live <strong>TSLAx on Solana</strong>. Regulated stock tokens retain issuer authorities — R4/R5 apply the RWA exemption instead of falsely VETOing.
          </p>
          <button
            type="button"
            disabled={Boolean(running)}
            onClick={() =>
              runScenario("s3", () =>
                postCheck({
                  token: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
                  side: "buy",
                  sizeUsd: 1000,
                  agentId: "playground-bot",
                  rationale: "Cross-market tokenized equity check",
                })
              )
            }
            className="glass-pill rounded-full px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {running === "s3" ? <RefreshCw className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
            <span>Run Live RWA Check</span>
          </button>
        </GlassCard>

        <GlassCard className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-purple-300 text-xs font-semibold">
            <Sparkles className="size-4" />
            <span>Scenario 4 · Live 2-Step Mem0 Learning Loop (R10)</span>
          </div>
          <p className="text-xs text-fg-2">
            Step 1 runs a live check that vetoes a thin pool (writing a real receipt-linked lesson to Mem0 Cloud); Step 2 re-checks the same token so Rule R10 recalls that real VETO.
          </p>
          <button
            type="button"
            disabled={Boolean(running)}
            onClick={() =>
              runScenario("s4", async () => {
                const radRes = await fetch("/api/v1/radar?tab=new");
                const rad = await radRes.json();
                const target = rad?.pools?.[0];
                if (!target?.baseMint) throw new Error("No live new Solana pool returned by CoinGecko");

                const first = await postCheck({
                  token: target.baseMint,
                  side: "buy",
                  sizeUsd: 10000,
                  agentId: "playground-bot",
                  rationale: "Step 1 live check before Mem0 recall",
                });

                setStepNote(
                  `Step 1 issued ${first.verdict} (${first.id}) and stored it in Mem0 (${first.mem0Decision?.id || "recorded"}). Re-checking ${target.baseSymbol} now with Rule R10 active…`
                );

                return postCheck({
                  token: target.baseMint,
                  side: "buy",
                  sizeUsd: 100,
                  agentId: "playground-bot",
                  rationale: "Step 2 live check testing Mem0 R10 recall",
                });
              })
            }
            className="glass-pill border-purple-400/35 text-purple-200 hover:bg-purple-500/15 rounded-full px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {running === "s4" ? <RefreshCw className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
            <span>Run Live Memory Loop</span>
          </button>
        </GlassCard>
      </div>

      {stepNote && (
        <div className="rounded-2xl border border-electric/35 bg-electric/10 px-4 py-2.5 text-xs text-blue-200">
          {stepNote}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-coral/35 bg-coral/10 px-4 py-2.5 text-xs text-coral">
          {error}
        </div>
      )}

      {receipt && <ReceiptView receipt={receipt} showActions />}
    </div>
  );
}
