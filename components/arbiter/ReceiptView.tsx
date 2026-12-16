"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink, Copy, Check, Database, Shield, Activity } from "lucide-react";
import { VerdictBadge, RuleStatusBadge } from "@/components/arbiter/VerdictBadge";
import { ShowApiDrawer } from "@/components/arbiter/ShowApiDrawer";
import { formatUsd, formatPct, shortAddress, cn } from "@/lib/utils";
import type { Receipt } from "@/lib/arbiter/types";

export function ReceiptView({
  receipt,
  showActions = true,
  onPublishSignal,
  publishing = false,
}: {
  receipt: Receipt;
  showActions?: boolean;
  onPublishSignal?: (receipt: Receipt) => void;
  publishing?: boolean;
}) {
  const [copied, setCopied] = React.useState(false);

  const copyHash = () => {
    navigator.clipboard?.writeText(receipt.hash);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const borderAccent =
    receipt.verdict === "APPROVE"
      ? "border-emerald-400/35 bg-emerald-500/[0.05]"
      : receipt.verdict === "CAUTION"
      ? "border-amber-400/35 bg-amber-500/[0.05]"
      : "border-rose-400/35 bg-rose-500/[0.06]";

  const snap = receipt.snapshot;

  return (
    <div className="space-y-4 min-w-0">
      {/* Verdict Header Ticket */}
      <div className={cn("terminal-panel border p-4 sm:p-5 space-y-3 min-w-0", borderAccent)}>
        <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <VerdictBadge verdict={receipt.verdict} size="lg" />
              <span className="text-base sm:text-lg font-semibold text-white tracking-tight num break-words">
                {receipt.intent.side.toUpperCase()} {formatUsd(receipt.intent.sizeUsd)} ·{" "}
                {receipt.token?.symbol || receipt.intent.token}
              </span>
              {receipt.token?.isRwa ? (
                <span className="rounded border border-sky-400/35 bg-sky-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-300 uppercase">
                  {receipt.token.rwaLabel || "Tokenized RWA"}
                </span>
              ) : (receipt.token?.assetTier || snap?.assetTier) ? (
                <span
                  className={cn(
                    "rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase",
                    (receipt.token?.assetTier || snap?.assetTier) === "established"
                      ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
                      : "border-amber-400/35 bg-amber-500/10 text-amber-300"
                  )}
                >
                  {receipt.token?.assetTierLabel ||
                    ((receipt.token?.assetTier || snap?.assetTier) === "established"
                      ? "Established Utility"
                      : "Long-Tail / Memecoin")}
                </span>
              ) : null}
              {snap?.safetyScore && (
                <span
                  className={cn(
                    "rounded border px-2 py-0.5 font-mono text-[10px] font-semibold num",
                    snap.safetyScore.total >= 80
                      ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
                      : snap.safetyScore.total >= 60
                      ? "border-amber-400/35 bg-amber-500/10 text-amber-300"
                      : "border-rose-400/35 bg-rose-500/10 text-rose-300"
                  )}
                  title={`Contract ${snap.safetyScore.contract} · Holders ${snap.safetyScore.holders} · Price ${snap.safetyScore.priceAction}`}
                >
                  Safety {snap.safetyScore.total}/100 · {snap.safetyScore.label}
                </span>
              )}
            </div>
            {receipt.token && (
              <div className="text-xs text-fg-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono break-words">
                <span className="font-sans text-white/80">{receipt.token.name}</span>
                <span>·</span>
                <code className="text-[11px] text-white/70">
                  {shortAddress(receipt.token.mint, 6, 6)}
                </code>
                {snap?.pool && (
                  <>
                    <span>·</span>
                    <span className="text-fg-3 break-words">
                      {snap.pool.dex} ({snap.pool.name})
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {showActions && receipt.verdict !== "VETO" && onPublishSignal && (
              <button
                type="button"
                disabled={publishing}
                onClick={() => onPublishSignal(receipt)}
                className="btn-machined rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {publishing ? "Logging..." : "Log as 24h Agent Call"}
              </button>
            )}
            {showActions && receipt.id !== "preview" && (
              <>
                <Link
                  href={`/verify/${receipt.id}`}
                  target="_blank"
                  className="glass-pill inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.08]"
                >
                  <span>Verify Receipt</span>
                  <ExternalLink className="size-3" />
                </Link>
                <Link
                  href="/receipts"
                  className="glass-pill inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-fg-2 hover:text-white hover:bg-white/[0.08]"
                >
                  <span>Dispute Replay →</span>
                </Link>
              </>
            )}
          </div>
        </div>

        <p className="text-sm text-white/90 leading-relaxed max-w-[75ch] break-words [overflow-wrap:anywhere]">
          {receipt.explanation}
        </p>

        {snap?.executionAdvisory && (
          <div className="rounded-lg border border-sky-400/30 bg-sky-500/[0.07] px-3 py-2 text-xs text-sky-200 leading-relaxed">
            <span className="font-mono text-[10px] uppercase font-semibold tracking-wider mr-2 text-sky-300">
              Execution Advisory:
            </span>
            {snap.executionAdvisory}
          </div>
        )}
      </div>

      {/* Taoscan 4-Cell Grounded Telemetry Strip */}
      {snap && (
        <div className="terminal-panel overflow-hidden grid grid-cols-2 sm:grid-cols-4 gap-px bg-white/[0.08]">
          <div className="p-3.5 sm:p-4 bg-[#0D0F13]">
            <div className="font-mono text-[10px] uppercase tracking-wider text-fg-3">CoinGecko Price</div>
            <div className="text-base font-semibold text-white num font-mono mt-1">
              {formatUsd(snap.priceUsd)}
            </div>
            <div className="text-[11px] text-fg-2 num font-mono mt-0.5">
              24h: {formatPct(snap.pool?.priceChange24hPct)}
            </div>
          </div>

          <div className="p-3.5 sm:p-4 bg-[#0D0F13]">
            <div className="font-mono text-[10px] uppercase tracking-wider text-fg-3">
              {snap.assetTier === "established" || snap.assetTier === "rwa" ? "Total Liquidity" : "Pool Reserve"}
            </div>
            <div className="text-base font-semibold text-white num font-mono mt-1">
              {formatUsd(
                snap.assetTier === "established" || snap.assetTier === "rwa"
                  ? snap.totalLiquidityUsd
                  : snap.pool?.reserveUsd,
                { compact: true }
              )}
            </div>
            <div className="text-[11px] text-fg-2 num font-mono mt-0.5">
              {snap.poolCount} pool(s) · primary {formatUsd(snap.pool?.reserveUsd, { compact: true })}
            </div>
          </div>

          <div className="p-3.5 sm:p-4 bg-[#0D0F13]">
            <div className="font-mono text-[10px] uppercase tracking-wider text-fg-3">Est. Slippage</div>
            <div className="text-base font-semibold text-white num font-mono mt-1">
              {snap.slippage.estimatedPct !== null ? `~${snap.slippage.estimatedPct}%` : "—"}
            </div>
            <div className="text-[10px] text-fg-3 mt-0.5">Constant-product est.</div>
          </div>

          <div className="p-3.5 sm:p-4 bg-[#0D0F13]">
            <div className="font-mono text-[10px] uppercase tracking-wider text-fg-3">LP-Adj. Top 10</div>
            <div className="text-base font-semibold text-white num font-mono mt-1">
              {snap.security.lpAdjustedTop10Pct !== null
                ? `${snap.security.lpAdjustedTop10Pct}%`
                : "—"}
            </div>
            <div className="text-[10px] text-fg-2 font-mono mt-0.5">
              {snap.security.excludedLpHolders > 0
                ? `${snap.security.excludedLpHolders} LP excl.`
                : `GT Score: ${snap.security.gtScore !== null ? Math.round(snap.security.gtScore) : "—"}`}
            </div>
          </div>
        </div>
      )}

      {/* Deterministic Policy Rules Table (R1-R13) */}
      <div className="terminal-panel overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-white/[0.015]">
          <div className="flex items-center gap-2">
            <Shield className="size-3.5 text-electric-hi shrink-0" strokeWidth={1.75} />
            <h3 className="font-mono text-[11px] uppercase tracking-wider font-semibold text-white">
              Deterministic Policy Rules (R1–R13)
            </h3>
          </div>
          <span className="font-mono text-[10px] text-fg-3">
            RULES DECIDE VERDICT · AI ONLY NARRATES
          </span>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {receipt.rules.map((r) => (
            <div
              key={r.id}
              className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-white/[0.02] transition-colors"
            >
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[10.5px] text-fg-3">{r.id}</span>
                  <span className="font-medium text-white">{r.name}</span>
                  <RuleStatusBadge status={r.status} />
                </div>
                <div className="text-[11px] text-fg-2 leading-relaxed break-words [overflow-wrap:anywhere]">
                  {r.detail}
                </div>
              </div>

              <div className="sm:text-right shrink-0 space-y-0.5 font-mono">
                <div className="text-xs font-medium text-white num break-words">{r.observed}</div>
                <div className="text-[10px] text-fg-3 num">Limit: {r.threshold}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Mem0 Citations */}
      <div className="terminal-panel overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.015]">
          <div className="flex items-center gap-2">
            <Database className="size-3.5 text-sky-400" strokeWidth={1.75} />
            <h3 className="font-mono text-[11px] uppercase tracking-wider font-semibold text-white">
              Mem0 Risk Memory Audit
            </h3>
          </div>
          <span className="font-mono text-[11px] text-fg-3 num">
            {receipt.memories.length} recalled
          </span>
        </div>

        <div className="p-4">
          {receipt.memories.length === 0 ? (
            <p className="text-xs text-fg-3">
              No prior failures, rugs, or policy breaches recalled for this asset.
            </p>
          ) : (
            <div className="space-y-2">
              {receipt.memories.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-white/[0.08] bg-[#090B0F] p-3 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 font-mono">
                      <span className="rounded border border-sky-400/30 bg-sky-500/12 text-sky-300 px-1.5 py-0.5 text-[9.5px] uppercase font-semibold">
                        {m.scope}
                      </span>
                      {m.severity && (
                        <span className="rounded border border-white/10 bg-white/[0.05] text-fg-2 px-1.5 py-0.5 text-[9.5px] uppercase">
                          {m.severity}
                        </span>
                      )}
                      <span className="text-[10px] text-fg-3">{m.backend}</span>
                    </div>
                    {m.receiptHash && (
                      <span className="font-mono text-[10px] text-fg-3">
                        receipt #{m.receiptHash.slice(0, 10)}
                      </span>
                    )}
                  </div>
                  <p className="text-white/90 leading-relaxed break-words [overflow-wrap:anywhere]">{m.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Cryptographic Receipt Footer */}
      <div className="terminal-panel p-4 flex flex-wrap items-center justify-between gap-3 text-xs min-w-0">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex items-center gap-2 text-fg-2 flex-wrap font-mono text-[11px]">
            <Activity className="size-3.5 text-mint shrink-0" strokeWidth={1.75} />
            <span className="break-all">
              Receipt <code className="text-white">{receipt.id}</code> · <span className="whitespace-nowrap">Seq #{receipt.seq}</span>
            </span>
            <span>·</span>
            <span className="num">
              Solana slot #{receipt.solana.slot?.toLocaleString() || "unavailable"}
            </span>
            {receipt.mem0Decision && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1 rounded border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-300 max-w-full break-all">
                  Mem0 ({receipt.mem0Decision.backend}): {receipt.mem0Decision.id || "recorded"}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-fg-3 font-mono break-all">
            <span>SHA-256: {receipt.hash}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={copyHash}
          className="glass-pill inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-mono text-white hover:bg-white/[0.08] cursor-pointer"
        >
          {copied ? <Check className="size-3 text-mint" /> : <Copy className="size-3" />}
          <span>{copied ? "Copied" : "Copy Hash"}</span>
        </button>
      </div>

      {/* Show the API Drawer */}
      <ShowApiDrawer traces={receipt.apiTraces} />
    </div>
  );
}
