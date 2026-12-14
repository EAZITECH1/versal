"use client";

import * as React from "react";
import Link from "next/link";
import { Radar, RefreshCw, ArrowRight } from "lucide-react";
import { GlassCard } from "@/components/GlassCard";
import { VerdictBadge } from "@/components/arbiter/VerdictBadge";
import { ShowApiDrawer } from "@/components/arbiter/ShowApiDrawer";
import { formatUsd, formatPct, shortAddress, cn } from "@/lib/utils";
import type { ApiTrace, RadarPool } from "@/lib/arbiter/types";

export default function RadarPage() {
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
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight flex items-center gap-2">
            <Radar className="size-6 text-electric" />
            <span>Solana Token Radar</span>
          </h1>
          <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
            Live Solana DEX pools and tokenized stocks (RWAs) screened via CoinGecko API. Click any token to run the full 11-rule arbiter.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadRadar(tab)}
          className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs text-white hover:bg-white/10 cursor-pointer"
        >
          <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 flex-wrap">
        {(
          [
            { id: "trending", label: "Trending Solana Pools" },
            { id: "new", label: "New Launches" },
            { id: "rwas", label: "Tokenized Stocks & RWAs" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-full px-4 py-1.5 text-xs font-medium border transition-colors cursor-pointer",
              tab === t.id
                ? "bg-electric text-white border-electric"
                : "bg-white/[0.04] text-fg-2 border-white/10 hover:text-white"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-2xl border border-coral/35 bg-coral/10 px-4 py-3 text-xs text-coral">
          {error}
        </div>
      )}

      <GlassCard className="p-4 sm:p-5">
        {loading ? (
          <div className="py-12 text-center text-xs text-fg-2">
            Scanning CoinGecko Solana pools…
          </div>
        ) : pools.length === 0 ? (
          <div className="py-12 text-center text-xs text-fg-3">No pools returned.</div>
        ) : (
          <div className="divide-y divide-white/5">
            {pools.map((p) => (
              <div
                key={`${p.address}-${p.baseMint}`}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-white">{p.baseSymbol}</span>
                    <span className="text-xs text-fg-2 truncate">{p.baseName}</span>
                    <VerdictBadge verdict={p.quickVerdict} />
                    {p.dex && (
                      <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[10px] text-fg-2">
                        {p.dex}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-fg-3">
                    <code className="font-mono">{shortAddress(p.baseMint, 6, 6)}</code>
                    {p.ageHours !== null && <span>· Age: {p.ageHours}h</span>}
                    <span>· {p.quickFlags.join(" · ")}</span>
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <div className="text-sm font-semibold text-white num">
                      {formatUsd(p.priceUsd)}
                    </div>
                    <div
                      className={cn(
                        "text-[11px] num",
                        p.priceChange24hPct >= 0 ? "text-mint" : "text-coral"
                      )}
                    >
                      {formatPct(p.priceChange24hPct)}
                    </div>
                  </div>

                  <div className="text-right hidden md:block">
                    <div className="text-xs text-white num">
                      {formatUsd(p.reserveUsd, { compact: true })}
                    </div>
                    <div className="text-[10px] text-fg-3">Liquidity</div>
                  </div>

                  <Link
                    href={`/dashboard?token=${encodeURIComponent(p.baseMint)}`}
                    className="btn-primary inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold"
                  >
                    <span>Check</span>
                    <ArrowRight className="size-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      <ShowApiDrawer traces={traces} />
    </div>
  );
}
