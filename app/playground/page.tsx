"use client";

import * as React from "react";
import { Play, RefreshCw, ShieldAlert, CheckCircle2, Sparkles, Building2 } from "lucide-react";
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
    <div className="space-y-5 max-w-[1200px]">
      <div>
        <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-fg-3">
          [ LIVE SIMULATION HARNESS ]
        </div>
        <h1 className="text-2xl font-medium text-white tracking-tight mt-0.5 flex items-center gap-2">
          <Play className="size-5 text-mint" strokeWidth={1.75} />
          <span>Agent Playground</span>
        </h1>
        <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
          Execute live bot scenarios against real CoinGecko Pro pools, Solana RPC authorities, and Mem0 Cloud. Zero static mocks.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="axon-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5" />
                [ SCENARIO 01 · BLUE-CHIP ]
              </span>
              <span className="font-mono text-[10px] text-fg-3">JUP · $1,000</span>
            </div>
            <h2 className="text-sm font-semibold text-white">Live Blue-Chip Check (JUP)</h2>
            <p className="text-xs text-fg-2 leading-relaxed">
              Bot proposes buying <strong className="text-white">$1,000 of JUP</strong>. Evaluates live CoinGecko Pro pool depth, LP-adjusted holders, smart-money traders, and writes to Mem0 Cloud.
            </p>
          </div>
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
            className="btn-machined self-start rounded-full px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {running === "s1" ? <RefreshCw className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
            <span>Run Live Check</span>
          </button>
        </div>

        <div className="axon-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                <ShieldAlert className="size-3.5" />
                [ SCENARIO 02 · SLIPPAGE TRAP ]
              </span>
              <span className="font-mono text-[10px] text-fg-3">NEW POOL · $25,000</span>
            </div>
            <h2 className="text-sm font-semibold text-white">Live Thin-Pool / Slippage Trap</h2>
            <p className="text-xs text-fg-2 leading-relaxed">
              Fetches a live newly launched Solana pool from CoinGecko and proposes a <strong className="text-white">$25,000</strong> buy. Triggers deterministic liquidity/slippage <strong className="text-rose-300">VETO</strong>.
            </p>
          </div>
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
            className="glass-pill border-rose-400/35 text-rose-300 hover:bg-rose-500/10 self-start rounded-full px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {running === "s2" ? <RefreshCw className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
            <span>Run Thin-Pool Trap</span>
          </button>
        </div>

        <div className="axon-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                <Building2 className="size-3.5" />
                [ SCENARIO 03 · RWA EXEMPTION ]
              </span>
              <span className="font-mono text-[10px] text-fg-3">TSLAx · $1,000</span>
            </div>
            <h2 className="text-sm font-semibold text-white">Live Tokenized Stock RWA (TSLAx)</h2>
            <p className="text-xs text-fg-2 leading-relaxed">
              Checks live <strong className="text-white">TSLAx on Solana</strong>. Regulated stock tokens retain issuer authorities—Rules R4/R5 apply the RWA exemption instead of falsely VETOing.
            </p>
          </div>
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
            className="glass-pill self-start rounded-full px-4 py-2 text-xs font-semibold text-white hover:bg-white/[0.08] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {running === "s3" ? <RefreshCw className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
            <span>Run Live RWA Check</span>
          </button>
        </div>

        <div className="axon-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                <Sparkles className="size-3.5" />
                [ SCENARIO 04 · MEM0 LOOP ]
              </span>
              <span className="font-mono text-[10px] text-fg-3">RULE R10 RECALL</span>
            </div>
            <h2 className="text-sm font-semibold text-white">Live 2-Step Mem0 Learning Loop (R10)</h2>
            <p className="text-xs text-fg-2 leading-relaxed">
              Step 1 runs a live check that vetoes a thin pool (writing a receipt-linked lesson to Mem0 Cloud); Step 2 re-checks the same mint so Rule R10 recalls that VETO.
            </p>
          </div>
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
            className="glass-pill border-sky-400/35 text-sky-300 hover:bg-sky-500/10 self-start rounded-full px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {running === "s4" ? <RefreshCw className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
            <span>Run Live Memory Loop</span>
          </button>
        </div>
      </div>

      {stepNote && (
        <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 px-4 py-2.5 font-mono text-xs text-sky-200">
          {stepNote}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-4 py-2.5 font-mono text-xs text-rose-300">
          {error}
        </div>
      )}

      {receipt && <ReceiptView receipt={receipt} showActions />}
    </div>
  );
}
