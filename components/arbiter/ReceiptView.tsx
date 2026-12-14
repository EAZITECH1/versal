"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink, Copy, Check, Database, Shield, Activity } from "lucide-react";
import { GlassCard } from "@/components/GlassCard";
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

  const bannerTint =
    receipt.verdict === "APPROVE"
      ? "border-mint/30 bg-mint/[0.06]"
      : receipt.verdict === "CAUTION"
      ? "border-amber-400/30 bg-amber-400/[0.06]"
      : "border-coral/35 bg-coral/[0.08]";

  const snap = receipt.snapshot;

  return (
    <div className="space-y-4">
      {/* Verdict Banner */}
      <div className={cn("rounded-2xl border p-4 sm:p-5 space-y-3", bannerTint)}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <VerdictBadge verdict={receipt.verdict} size="lg" />
              <span className="text-base sm:text-lg font-semibold text-white">
                {receipt.intent.side.toUpperCase()} {formatUsd(receipt.intent.sizeUsd)} ·{" "}
                {receipt.token?.symbol || receipt.intent.token}
              </span>
              {receipt.token?.isRwa && (
                <span className="rounded-full border border-electric/40 bg-electric/15 px-2.5 py-0.5 text-[10px] font-semibold text-blue-300">
                  {receipt.token.rwaLabel || "Tokenized RWA"}
                </span>
              )}
            </div>
            {receipt.token && (
              <div className="text-xs text-fg-2 flex flex-wrap items-center gap-2">
                <span>{receipt.token.name}</span>
                <span>·</span>
                <code className="font-mono text-[11px] text-white/70">
                  {shortAddress(receipt.token.mint, 6, 6)}
                </code>
                {snap?.pool && (
                  <>
                    <span>·</span>
                    <span>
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
                className="btn-primary rounded-full px-4 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {publishing ? "Publishing..." : "Publish as 24h Signal"}
              </button>
            )}
            {showActions && receipt.id !== "preview" && (
              <Link
                href={`/verify/${receipt.id}`}
                target="_blank"
                className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
              >
                <span>Verify Receipt</span>
                <ExternalLink className="size-3" />
              </Link>
            )}
          </div>
        </div>

        <p className="text-sm text-white/90 leading-relaxed">{receipt.explanation}</p>
      </div>

      {/* Key Grounded Metrics Strip */}
      {snap && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <GlassCard className="p-3.5">
            <div className="text-[11px] text-fg-3">CoinGecko Price</div>
            <div className="text-base font-semibold text-white num mt-0.5">
              {formatUsd(snap.priceUsd)}
            </div>
            <div className="text-[11px] text-fg-2 num">
              24h: {formatPct(snap.pool?.priceChange24hPct)}
            </div>
          </GlassCard>

          <GlassCard className="p-3.5">
            <div className="text-[11px] text-fg-3">Pool Reserve</div>
            <div className="text-base font-semibold text-white num mt-0.5">
              {formatUsd(snap.pool?.reserveUsd, { compact: true })}
            </div>
            <div className="text-[11px] text-fg-2 num">
              {snap.poolCount} pool(s) tracked
            </div>
          </GlassCard>

          <GlassCard className="p-3.5">
            <div className="text-[11px] text-fg-3">Est. Slippage</div>
            <div className="text-base font-semibold text-white num mt-0.5">
              {snap.slippage.estimatedPct !== null ? `~${snap.slippage.estimatedPct}%` : "—"}
            </div>
            <div className="text-[10px] text-fg-3">Constant-product est.</div>
          </GlassCard>

          <GlassCard className="p-3.5">
            <div className="text-[11px] text-fg-3">LP-Adj. Top 10 Holders</div>
            <div className="text-base font-semibold text-white num mt-0.5">
              {snap.security.lpAdjustedTop10Pct !== null
                ? `${snap.security.lpAdjustedTop10Pct}%`
                : "—"}
            </div>
            <div className="text-[10px] text-fg-2">
              {snap.security.excludedLpHolders > 0
                ? `${snap.security.excludedLpHolders} LP account(s) excluded`
                : `GT Score: ${snap.security.gtScore !== null ? Math.round(snap.security.gtScore) : "—"}`}
            </div>
          </GlassCard>
        </div>
      )}

      {/* Deterministic Policy Rules Table (R1-R11) */}
      <GlassCard className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="size-4 text-electric" />
            <h3 className="text-sm font-semibold text-white">
              Deterministic Policy Rules (R1–R11)
            </h3>
          </div>
          <span className="text-[11px] text-fg-3">
            Rules decide verdict · AI only narrates
          </span>
        </div>

        <div className="divide-y divide-white/5">
          {receipt.rules.map((r) => (
            <div
              key={r.id}
              className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[10px] text-fg-3">{r.id}</span>
                  <span className="font-medium text-white">{r.name}</span>
                  <RuleStatusBadge status={r.status} />
                </div>
                <div className="text-[11px] text-fg-2 leading-relaxed">{r.detail}</div>
              </div>

              <div className="sm:text-right shrink-0 space-y-0.5">
                <div className="text-xs font-medium text-white num">{r.observed}</div>
                <div className="text-[10px] text-fg-3 num">Limit: {r.threshold}</div>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* Mem0 Citations */}
      <GlassCard className="p-4 sm:p-5 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="size-4 text-purple-400" />
            <h3 className="text-sm font-semibold text-white">Mem0 Risk Memory Audit</h3>
          </div>
          <span className="text-[11px] text-fg-3 num">
            {receipt.memories.length} recalled
          </span>
        </div>

        {receipt.memories.length === 0 ? (
          <p className="text-xs text-fg-3">
            No prior failures, rugs, or policy breaches recalled for this asset.
          </p>
        ) : (
          <div className="space-y-2">
            {receipt.memories.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-purple-500/20 text-purple-300 px-1.5 py-0.5 text-[10px] uppercase font-semibold">
                      {m.scope}
                    </span>
                    {m.severity && (
                      <span className="rounded bg-white/10 text-fg-2 px-1.5 py-0.5 text-[10px] uppercase">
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
                <p className="text-white/90 leading-relaxed">{m.text}</p>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Cryptographic Receipt Strip */}
      <GlassCard className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-fg-2 flex-wrap">
            <Activity className="size-3.5 text-mint" />
            <span>
              Receipt <code className="text-white font-mono">{receipt.id}</code> · Seq #{receipt.seq}
            </span>
            <span>·</span>
            <span className="num">
              Solana slot #{receipt.solana.slot?.toLocaleString() || "unavailable"}
            </span>
            {receipt.mem0Decision && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/35 bg-purple-500/15 px-2 py-0.5 text-[10px] text-purple-200 font-mono">
                  Mem0 ({receipt.mem0Decision.backend}): {receipt.mem0Decision.id || "recorded"}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-fg-3 font-mono truncate">
            <span>SHA-256: {receipt.hash}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={copyHash}
          className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] text-white hover:bg-white/10 cursor-pointer"
        >
          {copied ? <Check className="size-3 text-mint" /> : <Copy className="size-3" />}
          <span>{copied ? "Copied" : "Copy Hash"}</span>
        </button>
      </GlassCard>

      {/* Show the API Drawer */}
      <ShowApiDrawer traces={receipt.apiTraces} />
    </div>
  );
}
