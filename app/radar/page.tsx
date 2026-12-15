"use client";

import * as React from "react";
import Link from "next/link";
import { Radar, RefreshCw, ArrowRight } from "lucide-react";
import { VerdictBadge } from "@/components/arbiter/VerdictBadge";
import { ShowApiDrawer } from "@/components/arbiter/ShowApiDrawer";
import { TokenSearchStrip } from "@/components/arbiter/TokenTradeBar";
import { formatUsd, formatPct, shortAddress, cn } from "@/lib/utils";
import type { ApiTrace, RadarPool } from "@/lib/arbiter/types";

export default function RadarPage() {
  const [previewToken, setPreviewToken] = React.useState("JUP");
  const [tab, setTab] = React.useState<"trending" | "new" | "rwas">("trending");
  const [pools, setPools] = React.useState<RadarPool[]>([]);
  const [traces, setTraces] = React.useState<ApiTrace[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadRadar = React.useCallback(async (selectedTab: "trending" | "new" | "rwas") => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/radar?tab=${selectedTab}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to load CoinGecko radar");
        setPools([]);
      } else {
        setPools(data.pools || []);
        setTraces(data.traces || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadRadar(tab);
  }, [tab, loadRadar]);

  return (
    <div className="space-y-5 max-w-[1200px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-fg-3">
            [ SOLANA POOL TELEMETRY ]
          </div>
          <h1 className="text-2xl font-medium text-white tracking-tight mt-0.5 flex items-center gap-2">
            <Radar className="size-5 text-mint" strokeWidth={1.75} />
            <span>Solana Token Radar</span>
          </h1>
          <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
            Live Solana DEX pools and tokenized stocks (RWAs) screened via CoinGecko API. Select any pool to run all 13 rules.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadRadar(tab)}
          className="glass-pill inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-mono text-xs text-white hover:bg-white/[0.06] cursor-pointer"
        >
          <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Live Solana Token Search & Telemetry Preview (Matches Dashboard Strip) */}
      <div className="terminal-panel overflow-visible p-4 sm:p-5">
        <TokenSearchStrip
          token={previewToken}
          onTokenChange={setPreviewToken}
          action={
            <Link
              href={`/dashboard?token=${encodeURIComponent(previewToken)}`}
              className="btn-machined inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold"
            >
              <span>Check in Arbiter</span>
              <ArrowRight className="size-3" />
            </Link>
          }
        />
      </div>

      {/* AXON Segmented Pill Switcher + Quick Verdict Key */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-xl border border-white/[0.08] bg-[#0D0F13] p-1 flex-wrap gap-1">
          {(
            [
              { id: "trending", label: "Trending Pools" },
              { id: "new", label: "New Launches" },
              { id: "rwas", label: "Tokenized Stocks & RWAs" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "rounded-lg px-3.5 py-1.5 font-mono text-xs font-medium transition-colors cursor-pointer",
                tab === t.id
                  ? "bg-[#F4F5F7] text-[#090A0D] font-semibold"
                  : "text-fg-2 hover:text-white"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="font-mono text-[10.5px] text-fg-3 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span>
            <strong className="text-emerald-300">APPROVE</strong>: Deep pool ≥$150k
          </span>
          <span>·</span>
          <span>
            <strong className="text-amber-300">CAUTION</strong>: New / mid depth
          </span>
          <span>·</span>
          <span>
            <strong className="text-rose-300">VETO</strong>: Thin pool &lt;$50k
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 font-mono text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="terminal-panel overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="skeleton h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : pools.length === 0 ? (
          <div className="py-12 text-center font-mono text-xs text-fg-3">No pools returned.</div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {pools.map((p) => (
              <div
                key={`${p.address}-${p.baseMint}`}
                className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-white">{p.baseSymbol}</span>
                    <span className="text-xs text-fg-2 truncate max-w-[180px]">{p.baseName}</span>
                    <VerdictBadge verdict={p.quickVerdict} />
                    {p.dex && (
                      <span className="rounded border border-white/10 bg-[#08090B] px-1.5 py-0.5 font-mono text-[10px] text-fg-2">
                        {p.dex}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] text-fg-3 break-words">
                    <code>{shortAddress(p.baseMint, 6, 6)}</code>
                    {p.ageHours !== null && <span>· Age: {p.ageHours}h</span>}
                    <span className="break-words">· {p.quickFlags.join(" · ")}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 sm:gap-4 shrink-0">
                  <div className="text-left sm:text-right font-mono">
                    <div className="text-sm font-semibold text-white num">
                      {formatUsd(p.priceUsd)}
                    </div>
                    <div
                      className={cn(
                        "text-[11px] num",
                        p.priceChange24hPct >= 0 ? "text-emerald-300" : "text-rose-300"
                      )}
                    >
                      {formatPct(p.priceChange24hPct)}
                    </div>
                  </div>

                  <div className="text-right font-mono">
                    <div className="text-xs text-white num">
                      {formatUsd(p.reserveUsd, { compact: true })}
                    </div>
                    <div className="text-[10px] text-fg-3 uppercase">Liquidity</div>
                  </div>

                  <Link
                    href={`/dashboard?token=${encodeURIComponent(p.baseMint)}`}
                    className="btn-machined inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold shrink-0"
                  >
                    <span>Check</span>
                    <ArrowRight className="size-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ShowApiDrawer traces={traces} />
    </div>
  );
}
