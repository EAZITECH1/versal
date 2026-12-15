"use client";

import * as React from "react";
import Link from "next/link";
import { FileCheck2, ExternalLink, RefreshCw, CheckCircle2, AlertTriangle, XOctagon } from "lucide-react";
import { VerdictBadge } from "@/components/arbiter/VerdictBadge";
import { ReceiptView } from "@/components/arbiter/ReceiptView";
import { SearchContext } from "@/components/layout/AppShell";
import { formatUsd, cn } from "@/lib/utils";
import { timeAgo } from "@/lib/time";
import type { DisputeReplayResult, Receipt } from "@/lib/arbiter/types";

export default function ReceiptsPage() {
  const { query } = React.useContext(SearchContext);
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
          ? "Execution reported on a VETO — Policy Breach recorded in Mem0 & Agent Reputation."
          : `Reported agent action: ${action.toUpperCase()}.`
      );
      await loadReplay(selected.id);
    }
  };

  const filteredReceipts = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return receipts;
    return receipts.filter((r) => {
      const hay = `${r.id} ${r.seq} ${r.verdict} ${r.intent.token} ${r.token?.symbol || ""} ${r.token?.name || ""} ${r.token?.mint || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [receipts, query]);

  return (
    <div className="space-y-5 max-w-[1200px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-fg-3">
            [ CRYPTOGRAPHIC AUDIT CHAIN ]
          </div>
          <h1 className="text-2xl font-medium text-white tracking-tight mt-0.5 flex items-center gap-2">
            <FileCheck2 className="size-5 text-mint" strokeWidth={1.75} />
            <span>Receipts &amp; Dispute Replay</span>
          </h1>
          <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
            Inspect the tamper-evident SHA-256 receipt chain and replay any verdict step by step.
          </p>
        </div>

        <button
          type="button"
          onClick={loadReceipts}
          className="glass-pill inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-mono text-xs text-white hover:bg-white/[0.06] cursor-pointer"
        >
          <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
          <span>Refresh</span>
        </button>
      </div>

      {receipts.length === 0 && !loading ? (
        <div className="terminal-panel p-8 text-center font-mono text-xs text-fg-3">
          No receipts recorded yet. Run a check in the{" "}
          <Link href="/dashboard" className="text-white underline">
            Arbiter Console
          </Link>{" "}
          or{" "}
          <Link href="/playground" className="text-white underline">
            Agent Playground
          </Link>
          .
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-4">
          {/* Left Ledger */}
          <div className="lg:col-span-4 min-w-0 terminal-panel overflow-hidden self-start">
            <div className="px-4 py-3 border-b border-white/[0.08] font-mono text-[10.5px] uppercase tracking-wider text-fg-3 bg-white/[0.015]">
              Receipt Ledger ({filteredReceipts.length})
            </div>
            <div className="divide-y divide-white/[0.06] max-h-[640px] overflow-y-auto scroll-panel">
              {filteredReceipts.length === 0 ? (
                <div className="p-6 text-center font-mono text-xs text-fg-3">
                  No receipts match &ldquo;{query.trim()}&rdquo;.
                </div>
              ) : (
                filteredReceipts.map((r) => {
                  const isSelected = selected?.id === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelected(r)}
                      className={cn(
                        "w-full text-left p-3.5 transition-colors space-y-1.5 cursor-pointer",
                        isSelected
                          ? "bg-white/[0.06] border-l-2 border-l-white"
                          : "hover:bg-white/[0.025]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="font-mono text-xs font-semibold text-white truncate">
                          #{r.seq} · {r.token?.symbol || r.intent.token}
                        </span>
                        <VerdictBadge verdict={r.verdict} />
                      </div>
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-fg-2">
                        <span className="num">
                          {r.intent.side.toUpperCase()} {formatUsd(r.intent.sizeUsd)}
                        </span>
                        <span className="shrink-0">{timeAgo(r.createdAt)}</span>
                      </div>
                      <div className="font-mono text-[10px] text-fg-3 truncate">{r.id}</div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Replay + Details */}
          <div className="lg:col-span-8 min-w-0 space-y-4">
            {selected && (
              <>
                <div className="terminal-panel overflow-hidden">
                  <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-white/[0.015]">
                    <div className="min-w-0">
                      <h2 className="font-mono text-xs uppercase tracking-wider font-semibold text-white">
                        Dispute Replay &amp; Audit
                      </h2>
                      <p className="text-[11px] text-fg-3 mt-0.5">
                        Simulate whether the agent obeyed or ignored this verdict, or open a shareable SHA-256 Public Proof.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => reportExecution("skipped")}
                        className="glass-pill rounded-lg px-3 py-1.5 font-mono text-[10.5px] text-fg-2 hover:text-white cursor-pointer"
                      >
                        Sim: Skipped
                      </button>
                      <button
                        type="button"
                        onClick={() => reportExecution("executed")}
                        className="glass-pill rounded-lg px-3 py-1.5 font-mono text-[10.5px] text-amber-300 hover:bg-amber-400/10 cursor-pointer"
                      >
                        Sim: Executed
                      </button>
                      <Link
                        href={`/verify/${selected.id}`}
                        target="_blank"
                        className="btn-machined inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-mono text-[10.5px] font-semibold"
                      >
                        <span>Public Proof</span>
                        <ExternalLink className="size-3" />
                      </Link>
                    </div>
                  </div>

                  <div className="p-4 sm:p-5 space-y-3">
                    {reportNotice && (
                      <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 font-mono text-xs text-amber-200 break-words [overflow-wrap:anywhere]">
                        {reportNotice}
                      </div>
                    )}

                    {replaying ? (
                      <div className="space-y-2 py-2">
                        <div className="skeleton h-12 w-full rounded-lg" />
                        <div className="skeleton h-10 w-full rounded-lg" />
                      </div>
                    ) : (
                      replay && (
                        <div className="space-y-3">
                          <div className="rounded-xl border border-white/[0.08] bg-[#08090B] p-3.5 flex flex-col gap-2.5 text-xs min-w-0">
                            <div className="space-y-0.5 min-w-0">
                              <div className="font-mono font-semibold text-white break-words [overflow-wrap:anywhere]">
                                CLASSIFICATION:{" "}
                                <span className="text-mint">{replay.classification}</span>
                              </div>
                              <div className="text-fg-2 break-words [overflow-wrap:anywhere]">
                                {replay.summary}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap font-mono">
                              <span
                                className={cn(
                                  "rounded px-2 py-0.5 text-[9.5px] font-semibold border max-w-full",
                                  replay.hashValid
                                    ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
                                    : "border-rose-400/35 bg-rose-500/10 text-rose-300"
                                )}
                              >
                                {replay.hashValid ? "HASH VERIFIED" : "HASH MISMATCH"}
                              </span>
                              <span
                                className={cn(
                                  "rounded px-2 py-0.5 text-[9.5px] font-semibold border max-w-full",
                                  replay.chainValid
                                    ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
                                    : "border-amber-400/35 bg-amber-500/10 text-amber-300"
                                )}
                              >
                                {replay.chainValid ? "CHAIN INTACT" : "CHAIN BREAK"}
                              </span>
                              {replay.mem0Verification && (
                                <span
                                  className={cn(
                                    "rounded px-2 py-0.5 text-[9.5px] font-semibold border max-w-full break-words",
                                    replay.mem0Verification.matched
                                      ? "border-sky-400/35 bg-sky-500/10 text-sky-300"
                                      : "border-amber-400/35 bg-amber-500/10 text-amber-300"
                                  )}
                                >
                                  {replay.mem0Verification.matched
                                    ? `MEM0 MATCHED (${replay.mem0Verification.backend})`
                                    : "MEM0 UNVERIFIED"}
                                </span>
                              )}
                              {replay.onChainAudit?.checked && (
                                <span
                                  className={cn(
                                    "rounded px-2 py-0.5 text-[9.5px] font-semibold border max-w-full",
                                    replay.onChainAudit.breachDetectedOnChain
                                      ? "border-rose-400/40 bg-rose-500/12 text-rose-300"
                                      : "border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
                                  )}
                                >
                                  {replay.onChainAudit.breachDetectedOnChain
                                    ? "ON-CHAIN VETO BREACH"
                                    : "ON-CHAIN AUDITED"}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#08090B]">
                            {replay.timeline.map((step) => (
                              <div
                                key={step.step}
                                className="flex items-start gap-2.5 text-xs p-3 min-w-0"
                              >
                                {step.status === "ok" ? (
                                  <CheckCircle2 className="size-4 text-emerald-300 shrink-0 mt-0.5" />
                                ) : step.status === "warn" ? (
                                  <AlertTriangle className="size-4 text-amber-300 shrink-0 mt-0.5" />
                                ) : (
                                  <XOctagon className="size-4 text-rose-300 shrink-0 mt-0.5" />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="font-medium text-white break-words">
                                    {step.step}
                                  </div>
                                  <div className="text-fg-2 text-[11px] break-words [overflow-wrap:anywhere]">
                                    {step.detail}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </div>

                <ReceiptView receipt={selected} showActions={false} />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
