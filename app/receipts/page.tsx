"use client";

import * as React from "react";
import Link from "next/link";
import { FileCheck2, ExternalLink, RefreshCw, CheckCircle2, AlertTriangle, XOctagon } from "lucide-react";
import { GlassCard } from "@/components/GlassCard";
import { VerdictBadge } from "@/components/arbiter/VerdictBadge";
import { ReceiptView } from "@/components/arbiter/ReceiptView";
import { formatUsd, cn } from "@/lib/utils";
import { timeAgo } from "@/lib/time";
import type { DisputeReplayResult, Receipt } from "@/lib/arbiter/types";

export default function ReceiptsPage() {
  const [receipts, setReceipts] = React.useState<Receipt[]>([]);
  const [selected, setSelected] = React.useState<Receipt | null>(null);
  const [replay, setReplay] = React.useState<DisputeReplayResult | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [replaying, setReplaying] = React.useState(false);
  const [reportNotice, setReportNotice] = React.useState<string | null>(null);

  const loadReceipts = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/receipts", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list: Receipt[] = data.receipts || [];
        setReceipts(list);
        if (list.length > 0 && !selected) {
          setSelected(list[0]);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [selected]);

  const loadReplay = React.useCallback(async (id: string) => {
    setReplaying(true);
    setReportNotice(null);
    try {
      const res = await fetch(`/api/v1/receipts/${id}/replay`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setReplay(data.replay || null);
      }
    } finally {
      setReplaying(false);
    }
  }, []);

  React.useEffect(() => {
    loadReceipts();
  }, [loadReceipts]);

  React.useEffect(() => {
    if (selected?.id) loadReplay(selected.id);
  }, [selected?.id, loadReplay]);

  const reportExecution = async (action: "executed" | "skipped") => {
    if (!selected) return;
    const res = await fetch(`/api/v1/receipts/${selected.id}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    if (res.ok) {
      setReportNotice(
        data.breachRecorded
          ? "Execution reported on a VETO — Policy Breach recorded in Mem0 & Agent Reputation!"
          : `Reported agent action: ${action.toUpperCase()}.`
      );
      await loadReplay(selected.id);
    }
  };

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight flex items-center gap-2">
            <FileCheck2 className="size-6 text-electric" />
            <span>Receipts &amp; Dispute Replay</span>
          </h1>
          <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
            Inspect the tamper-evident SHA-256 receipt chain and replay any verdict step by step.
          </p>
        </div>

        <button
          type="button"
          onClick={loadReceipts}
          className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs text-white hover:bg-white/10 cursor-pointer"
        >
          <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
          <span>Refresh</span>
        </button>
      </div>

      {receipts.length === 0 && !loading ? (
        <GlassCard className="p-8 text-center text-xs text-fg-3">
          No receipts recorded yet. Run a check in the{" "}
          <Link href="/dashboard" className="text-electric underline">
            Arbiter Console
          </Link>{" "}
          or{" "}
          <Link href="/playground" className="text-electric underline">
            Agent Playground
          </Link>
          .
        </GlassCard>
      ) : (
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Left Ledger */}
          <div className="lg:col-span-4 space-y-2.5">
            {receipts.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelected(r)}
                className={cn(
                  "w-full text-left rounded-2xl border p-3.5 transition-colors space-y-1.5 cursor-pointer",
                  selected?.id === r.id
                    ? "border-electric/55 bg-electric/[0.08]"
                    : "border-white/10 bg-white/[0.02] hover:bg-white/[0.04]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    #{r.seq} · {r.token?.symbol || r.intent.token}
                  </span>
                  <VerdictBadge verdict={r.verdict} />
                </div>
                <div className="flex items-center justify-between text-[11px] text-fg-2">
                  <span>
                    {r.intent.side.toUpperCase()} {formatUsd(r.intent.sizeUsd)}
                  </span>
                  <span>{timeAgo(r.createdAt)}</span>
                </div>
                <div className="font-mono text-[10px] text-fg-3 truncate">{r.id}</div>
              </button>
            ))}
          </div>

          {/* Right Replay + Details */}
          <div className="lg:col-span-8 space-y-4">
            {selected && (
              <>
                <GlassCard className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-white">Dispute Replay &amp; Audit</h2>
                      <p className="text-[11px] text-fg-3">
                        Recomputes SHA-256 hash, checks chain link, and classifies root cause.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => reportExecution("skipped")}
                        className="glass-pill rounded-full px-3 py-1 text-[11px] text-fg-2 hover:text-white cursor-pointer"
                      >
                        Simulate: Agent Skipped
                      </button>
                      <button
                        type="button"
                        onClick={() => reportExecution("executed")}
                        className="glass-pill rounded-full px-3 py-1 text-[11px] text-amber-300 hover:bg-amber-400/10 cursor-pointer"
                      >
                        Simulate: Agent Executed
                      </button>
                      <Link
                        href={`/verify/${selected.id}`}
                        target="_blank"
                        className="btn-primary inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold"
                      >
                        <span>Public Proof</span>
                        <ExternalLink className="size-3" />
                      </Link>
                    </div>
                  </div>

                  {reportNotice && (
                    <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                      {reportNotice}
                    </div>
                  )}

                  {replaying ? (
                    <div className="py-4 text-xs text-fg-2">Running dispute replay…</div>
                  ) : (
                    replay && (
                      <div className="space-y-3">
                        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="space-y-0.5">
                            <div className="font-semibold text-white">
                              Classification:{" "}
                              <span className="text-electric">{replay.classification}</span>
                            </div>
                            <div className="text-fg-2">{replay.summary}</div>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={cn(
                                "rounded-full px-2.5 py-0.5 text-[10px] font-semibold border",
                                replay.hashValid
                                  ? "border-mint/40 bg-mint/15 text-mint"
                                  : "border-coral/40 bg-coral/15 text-coral"
                              )}
                            >
                              {replay.hashValid ? "HASH VERIFIED" : "HASH MISMATCH"}
                            </span>
                            <span
                              className={cn(
                                "rounded-full px-2.5 py-0.5 text-[10px] font-semibold border",
                                replay.chainValid
                                  ? "border-mint/40 bg-mint/15 text-mint"
                                  : "border-amber-400/40 bg-amber-400/15 text-amber-300"
                              )}
                            >
                              {replay.chainValid ? "CHAIN INTACT" : "CHAIN BREAK"}
                            </span>
                            {replay.mem0Verification && (
                              <span
                                className={cn(
                                  "rounded-full px-2.5 py-0.5 text-[10px] font-semibold border",
                                  replay.mem0Verification.matched
                                    ? "border-purple-400/40 bg-purple-500/15 text-purple-200"
                                    : "border-amber-400/40 bg-amber-400/15 text-amber-300"
                                )}
                              >
                                {replay.mem0Verification.matched
                                  ? `MEM0 MATCHED (${replay.mem0Verification.backend})`
                                  : "MEM0 UNVERIFIED"}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="space-y-2">
                          {replay.timeline.map((step) => (
                            <div
                              key={step.step}
                              className="flex items-start gap-2.5 text-xs rounded-xl border border-white/5 bg-white/[0.02] p-2.5"
                            >
                              {step.status === "ok" ? (
                                <CheckCircle2 className="size-4 text-mint shrink-0 mt-0.5" />
                              ) : step.status === "warn" ? (
                                <AlertTriangle className="size-4 text-amber-300 shrink-0 mt-0.5" />
                              ) : (
                                <XOctagon className="size-4 text-coral shrink-0 mt-0.5" />
                              )}
                              <div>
                                <div className="font-medium text-white">{step.step}</div>
                                <div className="text-fg-2 text-[11px]">{step.detail}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                  )}
                </GlassCard>

                <ReceiptView receipt={selected} showActions={false} />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
