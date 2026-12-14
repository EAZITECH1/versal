"use client";

import * as React from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  ArrowRight,
  ShieldCheck,
  Database,
  FileCheck2,
  Bot,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { VerdictBadge } from "@/components/arbiter/VerdictBadge";
import { formatUsd, formatPct, shortAddress } from "@/lib/utils";
import type { RadarPool, Receipt } from "@/lib/arbiter/types";

export default function LandingPage() {
  const { data: session } = useSession();
  const [status, setStatus] = React.useState<{
    coingecko?: { tier: string };
    mem0?: { mode: string };
    solana?: { slot: number | null };
  } | null>(null);
  const [latestReceipt, setLatestReceipt] = React.useState<Receipt | null>(null);
  const [topPool, setTopPool] = React.useState<RadarPool | null>(null);
  const [loadingPreview, setLoadingPreview] = React.useState(true);

  React.useEffect(() => {
    Promise.all([
      fetch("/api/v1/status")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setStatus(d))
        .catch(() => null),
      fetch("/api/v1/receipts?limit=1")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.receipts?.[0]) setLatestReceipt(d.receipts[0]);
        })
        .catch(() => null),
      fetch("/api/v1/radar?tab=trending")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.pools?.[0]) setTopPool(d.pools[0]);
        })
        .catch(() => null),
    ]).finally(() => setLoadingPreview(false));
  }, []);

  return (
    <div className="min-h-screen bg-[#060913] text-white flex flex-col justify-between relative overflow-hidden">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/4 h-[520px] w-[520px] rounded-full bg-electric/15 blur-[130px]" />
        <div className="absolute bottom-0 right-1/5 h-[420px] w-[420px] rounded-full bg-[#6D5EF5]/15 blur-[130px]" />
      </div>

      {/* Top Navbar */}
      <header className="relative z-10 max-w-6xl w-full mx-auto px-6 py-6 flex items-center justify-between gap-4">
        <Logo markSize={30} textSize="text-[19px]" />
        <div className="flex items-center gap-3">
          <Link
            href="/radar"
            className="hidden sm:inline-flex text-xs font-medium text-fg-2 hover:text-white transition-colors px-3 py-1.5"
          >
            Token Radar
          </Link>
          <Link
            href="/agents"
            className="hidden sm:inline-flex text-xs font-medium text-fg-2 hover:text-white transition-colors px-3 py-1.5"
          >
            MCP &amp; Agents
          </Link>
          <Link
            href={session ? "/dashboard" : "/auth/signin"}
            className="inline-flex items-center gap-2 rounded-full bg-[#F7F5EE] hover:bg-white text-[#060913] px-5 py-2 text-xs font-semibold transition-colors"
          >
            <span>{session ? "Open Console" : "Sign In"}</span>
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </header>

      {/* Hero */}
      <main className="relative z-10 max-w-6xl w-full mx-auto px-6 py-10 sm:py-16 space-y-14">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[11px] text-fg-2">
              <span className="size-1.5 rounded-full bg-mint" />
              <span>Solana Pre-Trade Arbiter · Data by Coingecko API · Mem0 Memory</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-semibold tracking-tight leading-[1.08]">
              Stop AI trading agents from{" "}
              <span className="bg-gradient-to-r from-[#60A5FA] via-[#2F6BFF] to-[#19D49A] bg-clip-text text-transparent">
                burning capital
              </span>{" "}
              on bad Solana pools.
            </h1>

            <p className="text-base sm:text-lg text-fg-2 leading-relaxed max-w-2xl">
              Versal is a deterministic pre-trade arbiter and tamper-evident receipt engine.
              Before an AI agent swaps—or a human follows a signal—Versal checks live CoinGecko
              pool depth, slippage, mint/freeze authorities, LP-adjusted holders, and Mem0 risk
              memory to issue an{" "}
              <strong className="text-white">APPROVE</strong>,{" "}
              <strong className="text-amber-300">CAUTION</strong>, or{" "}
              <strong className="text-coral">VETO</strong> receipt.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={session ? "/dashboard" : "/auth/signin?callbackUrl=/dashboard"}
                className="btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold"
              >
                <span>Launch Arbiter Console</span>
                <ArrowRight className="size-4" />
              </Link>
              <Link
                href={session ? "/playground" : "/auth/signin?callbackUrl=/playground"}
                className="glass-pill inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-medium text-white hover:bg-white/10"
              >
                <Bot className="size-4 text-electric" />
                <span>Try Agent Playground</span>
              </Link>
            </div>

            {status && (
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-fg-3 pt-1">
                <span>
                  CoinGecko: <strong className="text-fg-2 uppercase">{status.coingecko?.tier || "pro"}</strong>
                </span>
                <span>·</span>
                <span>
                  Memory: <strong className="text-fg-2">{status.mem0?.mode || "mem0-cloud"}</strong>
                </span>
                <span>·</span>
                <span>
                  Solana Slot: <strong className="text-fg-2 num">#{status.solana?.slot?.toLocaleString() || "—"}</strong>
                </span>
              </div>
            )}
          </div>

          {/* Right Live Preview Card (100% live receipt or live CoinGecko pool) */}
          <div className="lg:col-span-5">
            <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-4 border border-white/15">
              {loadingPreview ? (
                <div className="py-12 text-center text-xs text-fg-2">
                  Loading live CoinGecko &amp; Mem0 state…
                </div>
              ) : latestReceipt ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">Latest Verified Arbiter Receipt</span>
                    <VerdictBadge verdict={latestReceipt.verdict} />
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-fg-2">Intent</span>
                      <span className="text-white font-medium">
                        {latestReceipt.intent.side.toUpperCase()} {formatUsd(latestReceipt.intent.sizeUsd)} ·{" "}
                        {latestReceipt.token?.symbol || latestReceipt.intent.token}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-fg-2">CoinGecko Price</span>
                      <span className="text-white font-medium num">
                        {formatUsd(latestReceipt.snapshot?.priceUsd)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-fg-2">Pool Reserve</span>
                      <span className="text-white font-medium num">
                        {formatUsd(latestReceipt.snapshot?.pool?.reserveUsd, { compact: true })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-fg-2">Solana Slot</span>
                      <span className="text-white font-mono text-[11px] num">
                        #{latestReceipt.solana.slot?.toLocaleString() || "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-fg-2">Mem0 Record</span>
                      <span className="text-purple-300 font-mono text-[11px]">
                        {latestReceipt.mem0Decision?.id || "recorded"}
                      </span>
                    </div>
                  </div>

                  <Link
                    href={`/verify/${latestReceipt.id}`}
                    className="rounded-2xl border border-mint/25 bg-mint/[0.06] p-3.5 text-xs flex items-center justify-between hover:bg-mint/[0.1] transition-colors"
                  >
                    <div className="flex items-center gap-2 text-mint">
                      <CheckCircle2 className="size-4" />
                      <span>Verify Receipt {latestReceipt.id}</span>
                    </div>
                    <ExternalLink className="size-3.5 text-mint" />
                  </Link>
                </>
              ) : topPool ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">Live Solana Pool Pulse (CoinGecko)</span>
                    <VerdictBadge verdict={topPool.quickVerdict} />
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-fg-2">Top Pool</span>
                      <span className="text-white font-medium">
                        {topPool.baseSymbol} ({topPool.dex || "Solana DEX"})
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-fg-2">Live Price</span>
                      <span className="text-white font-medium num">{formatUsd(topPool.priceUsd)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-fg-2">24h Change</span>
                      <span className="text-white font-medium num">{formatPct(topPool.priceChange24hPct)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-fg-2">Pool Liquidity</span>
                      <span className="text-white font-medium num">
                        {formatUsd(topPool.reserveUsd, { compact: true })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-fg-2">Mint</span>
                      <span className="text-fg-2 font-mono text-[11px]">
                        {shortAddress(topPool.baseMint, 6, 6)}
                      </span>
                    </div>
                  </div>

                  <Link
                    href={`/dashboard?token=${encodeURIComponent(topPool.baseMint)}`}
                    className="rounded-2xl border border-electric/30 bg-electric/10 p-3.5 text-xs flex items-center justify-between hover:bg-electric/20 transition-colors"
                  >
                    <span className="text-white font-medium">
                      Run 11-Rule Arbiter Check on {topPool.baseSymbol}
                    </span>
                    <ArrowRight className="size-3.5 text-electric" />
                  </Link>
                </>
              ) : (
                <div className="py-10 text-center text-xs text-fg-2">
                  Live Solana telemetry ready. Launch the Arbiter Console to generate the first signed receipt.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 3 Core Architecture Pillars */}
        <div className="grid md:grid-cols-3 gap-5">
          <div className="glass-card rounded-3xl p-6 space-y-2.5">
            <ShieldCheck className="size-6 text-electric" />
            <h2 className="text-base font-semibold text-white">Deterministic Policy Gate</h2>
            <p className="text-xs text-fg-2 leading-relaxed">
              11 fixed rules (R1–R11) evaluate liquidity, slippage, mint/freeze authority, RWA exemptions, LP-adjusted holder concentration, and smart money. AI only narrates—never overrides.
            </p>
          </div>
          <div className="glass-card rounded-3xl p-6 space-y-2.5">
            <Database className="size-6 text-purple-400" />
            <h2 className="text-base font-semibold text-white">Mem0 Risk Learning Loop</h2>
            <p className="text-xs text-fg-2 leading-relaxed">
              Every arbiter decision, policy breach, and 24h CoinGecko OHLCV settlement writes a receipt-linked record to Mem0 Cloud. Past failures automatically downgrade future risky setups.
            </p>
          </div>
          <div className="glass-card rounded-3xl p-6 space-y-2.5">
            <FileCheck2 className="size-6 text-mint" />
            <h2 className="text-base font-semibold text-white">Receipts, Replay &amp; MCP</h2>
            <p className="text-xs text-fg-2 leading-relaxed">
              Every verdict chains to the previous receipt via SHA-256 + Solana slot. External AI agents connect over REST or <code className="text-white">/api/mcp</code>, and anyone can verify receipts publicly.
            </p>
          </div>
        </div>
      </main>

      <footer className="relative z-10 max-w-6xl w-full mx-auto px-6 py-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-fg-3">
        <span>Versal · Verifiable Agent Arbiter on Solana</span>
        <a
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noreferrer"
          className="text-fg-2 hover:text-white transition-colors"
        >
          Data by Coingecko API
        </a>
      </footer>
    </div>
  );
}
