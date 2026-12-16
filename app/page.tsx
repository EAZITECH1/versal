"use client";

import * as React from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ShieldCheck,
  Database,
  FileCheck2,
  Bot,
  CheckCircle2,
  ExternalLink,
  Wallet,
  Cpu,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { VerdictBadge } from "@/components/arbiter/VerdictBadge";
import {
  FourStepPipeline,
  GlossaryProvider,
  GlossaryTerm,
  InteractiveArbiterDiagram,
  WhatVersalDoesNotDo,
} from "@/components/how-it-works/HowItWorksExplainer";
import { formatUsd, formatPct, shortAddress, cn } from "@/lib/utils";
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

  // Compute segmented rule bar fill from live receipt or pool liquidity
  const tickFillCount = React.useMemo(() => {
    if (latestReceipt) {
      const passed = latestReceipt.rules.filter(
        (r) => r.status === "pass" || r.status === "skip"
      ).length;
      return Math.max(4, Math.round((passed / Math.max(1, latestReceipt.rules.length)) * 24));
    }
    if (topPool) {
      return topPool.quickVerdict === "APPROVE"
        ? 21
        : topPool.quickVerdict === "CAUTION"
        ? 14
        : 7;
    }
    return 18;
  }, [latestReceipt, topPool]);

  return (
    <GlossaryProvider>
    <div className="min-h-[100dvh] obsidian-grid text-[#F4F5F7] flex flex-col justify-between relative overflow-hidden">
      {/* Subtle architectural top ambient glow (cobalt, strictly muted) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-56 left-1/2 -translate-x-1/2 h-[440px] w-[760px] rounded-full bg-[#2563EB]/[0.09] blur-[140px]" />
      </div>

      {/* Top Architectural Navbar */}
      <header className="relative z-10 max-w-[1320px] w-full mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-4 border-b border-white/[0.06]">
        <Logo markSize={28} />

        <nav className="flex items-center gap-2 sm:gap-5">
          <Link
            href="/how-it-works"
            className="hidden sm:inline-flex font-mono text-xs text-fg-2 hover:text-white transition-colors px-2.5 py-1.5"
          >
            How It Works
          </Link>
          <Link
            href="/radar"
            className="hidden sm:inline-flex font-mono text-xs text-fg-2 hover:text-white transition-colors px-2.5 py-1.5"
          >
            Token Radar
          </Link>
          <Link
            href="/playground"
            className="hidden md:inline-flex font-mono text-xs text-fg-2 hover:text-white transition-colors px-2.5 py-1.5"
          >
            Live Demos
          </Link>
          <Link
            href="/agents"
            className="hidden sm:inline-flex font-mono text-xs text-fg-2 hover:text-white transition-colors px-2.5 py-1.5"
          >
            MCP &amp; Agents
          </Link>
          <ThemeToggle />
          <Link
            href={session ? "/dashboard" : "/auth/signin"}
            className="group btn-machined inline-flex items-center gap-2.5 rounded-full pl-4 pr-1.5 py-1.5 text-xs font-semibold"
          >
            <span>{session ? "Open Console" : "Sign In"}</span>
            <span className="size-6 rounded-full bg-[#090A0D] text-white inline-flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5">
              <ArrowRight className="size-3" strokeWidth={2} />
            </span>
          </Link>
        </nav>
      </header>

      <main className="relative z-10 max-w-[1320px] w-full mx-auto px-5 sm:px-8">
        {/* ─── Hero Section (12-col Asymmetric Split) ───────────────────────── */}
        <section className="min-h-[calc(100dvh-80px)] py-12 sm:py-16 lg:py-20 flex items-center">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center w-full">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.32, 0.72, 0, 1] }}
              className="lg:col-span-7 min-w-0 space-y-6"
            >
              <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-fg-2">
                <span className="size-1.5 rounded-full bg-mint animate-pulse" />
                <span>[ Solana Pre-Trade Arbiter · Data by Coingecko API · Mem0 ]</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-medium tracking-[-0.035em] leading-[1.04] text-white">
                Stop AI trading agents from burning capital on bad Solana pools.
              </h1>

              <p className="text-base sm:text-[17px] text-fg-2 leading-relaxed max-w-[56ch]">
                Versal is a deterministic pre-trade arbiter and tamper-evident receipt engine built for
                autonomous Solana AI trading agents. Before any bot swaps over MCP or REST, Versal inspects
                live CoinGecko pool depth, slippage, mint/freeze authorities, LP-adjusted holders, and{" "}
                <strong className="text-white">Mem0</strong>—serving as a verifiable record for every trade
                an agent takes and every trade it skips—to issue an{" "}
                <strong className="font-mono text-sm text-emerald-300">APPROVE</strong>,{" "}
                <strong className="font-mono text-sm text-amber-300">CAUTION</strong>, or{" "}
                <strong className="font-mono text-sm text-rose-300">VETO</strong> receipt.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href={session ? "/dashboard" : "/auth/signin?callbackUrl=/dashboard"}
                  className="group btn-cobalt inline-flex items-center gap-3 rounded-full pl-5 pr-2 py-2 text-sm font-semibold"
                >
                  <span>Launch Arbiter Console</span>
                  <span className="size-7 rounded-full bg-white/15 text-white inline-flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5">
                    <ArrowRight className="size-3.5" strokeWidth={2} />
                  </span>
                </Link>
                <Link
                  href={session ? "/playground" : "/auth/signin?callbackUrl=/playground"}
                  className="glass-pill inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-medium text-white hover:bg-white/[0.06]"
                >
                  <Bot className="size-4 text-mint" strokeWidth={1.75} />
                  <span>Try Agent Playground</span>
                </Link>
              </div>

              {/* Live Telemetry Strip */}
              <div className="pt-3 border-t border-white/[0.07] flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] text-fg-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-mint" />
                  COINGECKO:{" "}
                  <strong className="text-white uppercase">
                    {status?.coingecko?.tier || "PRO"}
                  </strong>
                </span>
                <span>
                  MEMORY:{" "}
                  <strong className="text-white uppercase">
                    {status?.mem0?.mode || "mem0-cloud"}
                  </strong>
                </span>
                <span>
                  MCP:{" "}
                  <strong className="text-white">/api/mcp (6 Tools)</strong>
                </span>
                <span>
                  SOLANA SLOT:{" "}
                  <strong className="text-white num">
                    #{status?.solana?.slot?.toLocaleString() || "—"}
                  </strong>
                </span>
              </div>
            </motion.div>

            {/* Right Double-Bezel Hardware Receipt / Live Pool Frame */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08, ease: [0.32, 0.72, 0, 1] }}
              className="lg:col-span-5 min-w-0"
            >
              <div className="double-bezel min-w-0">
                <div className="double-bezel-core p-5 space-y-4">
                  {loadingPreview ? (
                    <div className="space-y-3 py-6">
                      <div className="flex justify-between">
                        <div className="skeleton h-4 w-40 rounded" />
                        <div className="skeleton h-5 w-16 rounded" />
                      </div>
                      <div className="skeleton h-7 w-full rounded" />
                      <div className="skeleton h-28 w-full rounded-lg" />
                      <div className="skeleton h-10 w-full rounded-lg" />
                    </div>
                  ) : latestReceipt ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10.5px] uppercase tracking-wider text-fg-2">
                          Latest Verified Receipt
                        </span>
                        <VerdictBadge verdict={latestReceipt.verdict} />
                      </div>

                      {/* AXON Segmented Policy Bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between font-mono text-[10px] text-fg-3">
                          <span>POLICY GATE SCORE</span>
                          <span className="text-white num">
                            {latestReceipt.rules.filter((r) => r.status === "pass" || r.status === "skip").length}/
                            {latestReceipt.rules.length} RULES CLEAR
                          </span>
                        </div>
                        <div className="grid grid-cols-24 gap-1 h-5">
                          {Array.from({ length: 24 }).map((_, i) => (
                            <span
                              key={i}
                              className={cn(
                                "rounded-[2px]",
                                i < tickFillCount ? "bg-white" : "bg-white/[0.08]"
                              )}
                            />
                          ))}
                        </div>
                      </div>

                      {/* Taoscan Terminal Telemetry Rows */}
                      <div className="rounded-xl border border-white/[0.08] bg-[#08090B] divide-y divide-white/[0.06] text-xs">
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-fg-3">INTENT</span>
                          <span className="font-mono text-white font-medium num">
                            {latestReceipt.intent.side.toUpperCase()}{" "}
                            {formatUsd(latestReceipt.intent.sizeUsd)} ·{" "}
                            {latestReceipt.token?.symbol || latestReceipt.intent.token}
                          </span>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-fg-3">COINGECKO PRICE</span>
                          <span className="font-mono text-white font-medium num">
                            {formatUsd(latestReceipt.snapshot?.priceUsd)}
                          </span>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-fg-3">POOL RESERVE</span>
                          <span className="font-mono text-white font-medium num">
                            {formatUsd(latestReceipt.snapshot?.pool?.reserveUsd, { compact: true })}
                          </span>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-fg-3">SOLANA SLOT</span>
                          <span className="font-mono text-white num">
                            #{latestReceipt.solana.slot?.toLocaleString() || "—"}
                          </span>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-fg-3">MEM0 RECORD</span>
                          <span className="font-mono text-sky-300 text-[11px] truncate max-w-[170px]">
                            {latestReceipt.mem0Decision?.id || "recorded"}
                          </span>
                        </div>
                      </div>

                      <Link
                        href={`/verify/${latestReceipt.id}`}
                        className="group rounded-xl border border-emerald-400/30 bg-emerald-500/[0.06] px-4 py-3 text-xs flex items-center justify-between hover:bg-emerald-500/[0.12] transition-colors"
                      >
                        <div className="flex items-center gap-2 text-emerald-300 font-mono">
                          <CheckCircle2 className="size-4" strokeWidth={1.75} />
                          <span>Verify Receipt {latestReceipt.id}</span>
                        </div>
                        <ExternalLink className="size-3.5 text-emerald-300 transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    </>
                  ) : topPool ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10.5px] uppercase tracking-wider text-fg-2">
                          Live Solana Pool Pulse
                        </span>
                        <VerdictBadge verdict={topPool.quickVerdict} />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between font-mono text-[10px] text-fg-3">
                          <span>COINGECKO PRO TELEMETRY</span>
                          <span className="text-white num">
                            {formatUsd(topPool.reserveUsd, { compact: true })} DEPTH
                          </span>
                        </div>
                        <div className="grid grid-cols-24 gap-1 h-5">
                          {Array.from({ length: 24 }).map((_, i) => (
                            <span
                              key={i}
                              className={cn(
                                "rounded-[2px]",
                                i < tickFillCount ? "bg-white" : "bg-white/[0.08]"
                              )}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/[0.08] bg-[#08090B] divide-y divide-white/[0.06] text-xs">
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-fg-3">TOP POOL</span>
                          <span className="font-mono text-white font-medium">
                            {topPool.baseSymbol} ({topPool.dex || "Solana DEX"})
                          </span>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-fg-3">LIVE PRICE</span>
                          <span className="font-mono text-white font-medium num">
                            {formatUsd(topPool.priceUsd)}
                          </span>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-fg-3">24H CHANGE</span>
                          <span
                            className={cn(
                              "font-mono font-medium num",
                              topPool.priceChange24hPct >= 0 ? "text-emerald-300" : "text-rose-300"
                            )}
                          >
                            {formatPct(topPool.priceChange24hPct)}
                          </span>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-fg-3">LIQUIDITY</span>
                          <span className="font-mono text-white font-medium num">
                            {formatUsd(topPool.reserveUsd, { compact: true })}
                          </span>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-fg-3">MINT</span>
                          <span className="font-mono text-fg-2 text-[11px]">
                            {shortAddress(topPool.baseMint, 6, 6)}
                          </span>
                        </div>
                      </div>

                      <Link
                        href={`/dashboard?token=${encodeURIComponent(topPool.baseMint)}`}
                        className="group btn-machined rounded-xl px-4 py-3 text-xs font-semibold flex items-center justify-between"
                      >
                        <span>Run 13-Rule Arbiter Check on {topPool.baseSymbol}</span>
                        <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    </>
                  ) : (
                    <div className="py-10 text-center font-mono text-xs text-fg-2">
                      Live Solana telemetry online. Open the Arbiter Console to emit the first signed receipt.
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ─── How Versal Works in 60 Seconds (Tripwire-Inspired Beginner Section) ─── */}
        <section id="how-it-works" className="py-16 sm:py-24 border-t border-white/[0.07] space-y-12">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-5 space-y-4">
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-mint">
                [ How It Works · In 60 Seconds ]
              </div>
              <h2 className="text-2xl sm:text-3xl font-medium tracking-tight leading-[1.12] text-white">
                New to Versal? Here&apos;s what happens before an AI bot trades.
              </h2>
              <p className="text-sm text-fg-2 leading-relaxed">
                Every Solana token trades against a{" "}
                <GlossaryTerm id="pool">liquidity pool</GlossaryTerm>. Without a check, an AI agent
                can buy a <GlossaryTerm id="copycat">copycat mint</GlossaryTerm>, burn capital on{" "}
                <GlossaryTerm id="slippage">slippage</GlossaryTerm>, or get trapped by an active{" "}
                <GlossaryTerm id="freeze">freeze authority</GlossaryTerm>.
              </p>
              <p className="text-sm text-fg-2 leading-relaxed">
                Versal sits between the agent and the swap—auto-classifying{" "}
                <strong className="text-white">RWAs</strong>,{" "}
                <strong className="text-white">Established Utility tokens</strong>, and{" "}
                <strong className="text-white">Long-Tail Memecoins</strong>, sealing a{" "}
                <GlossaryTerm id="receipt">SHA-256 receipt</GlossaryTerm>, and logging every trade
                taken <em>and</em> skipped to <GlossaryTerm id="mem0">Mem0</GlossaryTerm>.
              </p>
              <div className="pt-1">
                <Link
                  href="/how-it-works"
                  className="glass-pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-mono text-white hover:bg-white/[0.08]"
                >
                  <span>Read the full 60-second walkthrough &amp; live proof</span>
                  <ArrowRight className="size-3.5 text-mint" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7 min-w-0">
              <InteractiveArbiterDiagram />
            </div>
          </div>

          <FourStepPipeline />

          <div className="space-y-4 pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-lg sm:text-xl font-medium tracking-tight text-white">
                What Versal does not do
              </h3>
              <span className="font-mono text-[11px] text-fg-3">
                Clear limits · Zero wallet custody · Zero financial advice
              </span>
            </div>
            <WhatVersalDoesNotDo />
          </div>
        </section>

        {/* ─── Asymmetric 2 + 1 + 2 Bento Section (ChainFund Reference) ────── */}
        <section className="py-20 sm:py-28 border-t border-white/[0.07] space-y-12">
          <div className="grid lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-7 space-y-3">
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-fg-3">
                [ Why Versal? ]
              </div>
              <h2 className="text-3xl sm:text-4xl font-medium tracking-tight leading-[1.1] text-white">
                Deterministic guardrails, machine-verified before execution.
              </h2>
            </div>
            <div className="lg:col-span-5 space-y-4 lg:justify-self-end max-w-md">
              <p className="text-sm text-fg-2 leading-relaxed">
                Versal pairs institutional CoinGecko Pro liquidity telemetry with Mem0 risk recall so trading agents never hallucinate through a thin pool or copycat mint.
              </p>
              <Link
                href={session ? "/dashboard" : "/auth/signin?callbackUrl=/dashboard"}
                className="group btn-cobalt inline-flex items-center gap-2.5 rounded-full pl-4 pr-1.5 py-1.5 text-xs font-semibold"
              >
                <span>Open Arbiter Console</span>
                <span className="size-6 rounded-full bg-white/15 text-white inline-flex items-center justify-center transition-transform group-hover:translate-x-0.5">
                  <ArrowRight className="size-3" />
                </span>
              </Link>
            </div>
          </div>

          {/* 3-Track Asymmetric 2 + 1 + 2 Bento Grid */}
          <div className="grid lg:grid-cols-12 gap-4 items-stretch">
            {/* Left Stack (2 cards) */}
            <div className="lg:col-span-4 flex flex-col gap-4">
              <div className="axon-card relative overflow-hidden p-6 flex-1 flex flex-col justify-between min-h-[210px]">
                <div className="dot-matrix-corner pointer-events-none absolute right-3 bottom-3 h-16 w-24 opacity-40" />
                <div className="size-10 rounded-xl border border-white/10 bg-[#08090B] flex items-center justify-center mb-5">
                  <ShieldCheck className="size-5 text-white" strokeWidth={1.6} />
                </div>
                <div className="space-y-2 relative z-10">
                  <h3 className="text-base font-medium text-white">13-Rule Policy Gate</h3>
                  <p className="text-xs text-fg-2 leading-relaxed">
                    Fixed rules R1–R13 check copycat mints, pool reserve depth, slippage, mint/freeze authorities, RWA exemptions, LP-adjusted concentration, active LP drains, and 7d holder growth.
                  </p>
                </div>
              </div>

              <div className="axon-card relative overflow-hidden p-6 flex-1 flex flex-col justify-between min-h-[210px]">
                <div className="dot-matrix-corner pointer-events-none absolute right-3 bottom-3 h-16 w-24 opacity-40" />
                <div className="size-10 rounded-xl border border-white/10 bg-[#08090B] flex items-center justify-center mb-5">
                  <Wallet className="size-5 text-mint" strokeWidth={1.6} />
                </div>
                <div className="space-y-2 relative z-10">
                  <h3 className="text-base font-medium text-white">Zero-Custody Agent Vault Guard</h3>
                  <p className="text-xs text-fg-2 leading-relaxed">
                    Read-only inspection of any autonomous agent&apos;s Solana vault address enforces position sizing limits (Rule R9) against live CoinGecko balances—without touching private keys.
                  </p>
                </div>
              </div>
            </div>

            {/* Center Tall Focal Circuit Hub (ChainFund centerpiece) */}
            <div className="lg:col-span-4 axon-card relative overflow-hidden p-6 flex flex-col justify-between min-h-[436px]">
              {/* Cobalt under-glow matching ChainFund center card */}
              <div className="pointer-events-none absolute -bottom-16 left-1/2 -translate-x-1/2 h-56 w-56 rounded-full bg-[#2563EB]/40 blur-[70px]" />

              <div className="space-y-2 relative z-10">
                <div className="size-10 rounded-xl border border-white/10 bg-[#08090B] flex items-center justify-center mb-4">
                  <Cpu className="size-5 text-electric-hi" strokeWidth={1.6} />
                </div>
                <h3 className="text-base font-medium text-white">
                  Verifiable Pre-Trade Circuit
                </h3>
                <p className="text-xs text-fg-2 leading-relaxed">
                  Every trade intent converges live CoinGecko Pro, Solana RPC, and Mem0 signals into a chained SHA-256 receipt. AI only narrates—never overrides.
                </p>
              </div>

              {/* Animated SVG Circuit Diagram */}
              <div className="keep-dark relative z-10 mt-6 rounded-xl border border-white/[0.08] bg-[#08090B]/90 p-4">
                <svg
                  viewBox="0 0 320 180"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Versal circuit combining CoinGecko Pro, Solana RPC, and Mem0 into a verifiable SHA-256 verdict"
                >
                  {/* Trace paths */}
                  <path
                    d="M42 36 H115 L140 76"
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M42 90 H130"
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M42 144 H115 L140 104"
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M190 90 H278"
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="1.5"
                  />

                  {/* Animated Cobalt/Mint Pulses */}
                  <path
                    d="M42 36 H115 L140 76"
                    fill="none"
                    stroke="#3B82F6"
                    strokeWidth="2"
                    strokeDasharray="10 54"
                    style={{ animation: "var(--animate-trace-flow)" }}
                  />
                  <path
                    d="M42 90 H130"
                    fill="none"
                    stroke="#2DD4BF"
                    strokeWidth="2"
                    strokeDasharray="10 54"
                    style={{ animation: "var(--animate-trace-flow)" }}
                  />
                  <path
                    d="M42 144 H115 L140 104"
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth="2"
                    strokeDasharray="10 54"
                    style={{ animation: "var(--animate-trace-flow)" }}
                  />
                  <path
                    d="M190 90 H278"
                    fill="none"
                    stroke="#F4F5F7"
                    strokeWidth="2"
                    strokeDasharray="12 52"
                    style={{ animation: "var(--animate-trace-flow)" }}
                  />

                  {/* Left source nodes */}
                  <g>
                    <rect x="8" y="22" width="76" height="28" rx="6" fill="#111318" stroke="rgba(255,255,255,0.14)" />
                    <text x="46" y="40" textAnchor="middle" fill="#F4F5F7" fontSize="9.5" fontFamily="monospace">
                      COINGECKO
                    </text>
                  </g>
                  <g>
                    <rect x="8" y="76" width="76" height="28" rx="6" fill="#111318" stroke="rgba(255,255,255,0.14)" />
                    <text x="46" y="94" textAnchor="middle" fill="#2DD4BF" fontSize="9.5" fontFamily="monospace">
                      SOLANA RPC
                    </text>
                  </g>
                  <g>
                    <rect x="8" y="130" width="76" height="28" rx="6" fill="#111318" stroke="rgba(255,255,255,0.14)" />
                    <text x="46" y="148" textAnchor="middle" fill="#38BDF8" fontSize="9.5" fontFamily="monospace">
                      MEM0 CLOUD
                    </text>
                  </g>

                  {/* Center Arbitrator Chip */}
                  <g>
                    <rect
                      x="126"
                      y="58"
                      width="68"
                      height="64"
                      rx="12"
                      fill="#0E1424"
                      stroke="#3B82F6"
                      strokeWidth="1.5"
                    />
                    <text x="160" y="86" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="600" fontFamily="monospace">
                      VERSAL
                    </text>
                    <text x="160" y="101" textAnchor="middle" fill="#93C5FD" fontSize="8.5" fontFamily="monospace">
                      R1–R13
                    </text>
                  </g>

                  {/* Output Receipt Node */}
                  <g>
                    <rect x="234" y="68" width="78" height="44" rx="8" fill="#F4F5F7" />
                    <text x="273" y="87" textAnchor="middle" fill="#090A0D" fontSize="9.5" fontWeight="700" fontFamily="monospace">
                      SHA-256
                    </text>
                    <text x="273" y="101" textAnchor="middle" fill="#090A0D" fontSize="8.5" fontFamily="monospace">
                      RECEIPT
                    </text>
                  </g>
                </svg>
              </div>
            </div>

            {/* Right Stack (2 cards) */}
            <div className="lg:col-span-4 flex flex-col gap-4">
              <div className="axon-card relative overflow-hidden p-6 flex-1 flex flex-col justify-between min-h-[210px]">
                <div className="dot-matrix-corner pointer-events-none absolute right-3 bottom-3 h-16 w-24 opacity-40" />
                <div className="size-10 rounded-xl border border-white/10 bg-[#08090B] flex items-center justify-center mb-5">
                  <Database className="size-5 text-sky-400" strokeWidth={1.6} />
                </div>
                <div className="space-y-2 relative z-10">
                  <h3 className="text-base font-medium text-white">Mem0 Verifiable Trade Memory</h3>
                  <p className="text-xs text-fg-2 leading-relaxed">
                    Mem0 serves as the verifiable layer for every trade an agent takes and every trade it skips—linking every verdict, execution, skip, policy breach, and 24h OHLCV settlement to its SHA-256 receipt.
                  </p>
                </div>
              </div>

              <div className="axon-card relative overflow-hidden p-6 flex-1 flex flex-col justify-between min-h-[210px]">
                <div className="dot-matrix-corner pointer-events-none absolute right-3 bottom-3 h-16 w-24 opacity-40" />
                <div className="size-10 rounded-xl border border-white/10 bg-[#08090B] flex items-center justify-center mb-5">
                  <FileCheck2 className="size-5 text-emerald-300" strokeWidth={1.6} />
                </div>
                <div className="space-y-2 relative z-10">
                  <h3 className="text-base font-medium text-white">Dispute Replay &amp; /api/mcp</h3>
                  <p className="text-xs text-fg-2 leading-relaxed">
                    Replay any verdict step by step, verify hashes client-side with WebCrypto, and connect Claude, Cursor, or custom bots over REST or <code className="font-mono text-white">/api/mcp</code>.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ─── Split Numbers / Live Telemetry Section (ChainFund Reference) ── */}
        <section className="py-20 sm:py-24 border-t border-white/[0.07]">
          <div className="grid lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-3">
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-fg-3">
                [ Versal in numbers ]
              </div>
              <h2 className="text-3xl sm:text-4xl font-medium tracking-tight leading-[1.1] text-white">
                Verifiable policy telemetry, live on Solana.
              </h2>
              <p className="text-sm text-fg-2 leading-relaxed max-w-[44ch]">
                Zero mocked metrics—every rule threshold, MCP tool, and slot stamp reflects the live system state.
              </p>
            </div>

            <div className="lg:col-span-7 divide-y divide-white/[0.08] border-y border-white/[0.08]">
              <div className="py-7 flex items-baseline justify-between gap-4">
                <div className="font-mono text-4xl sm:text-5xl font-medium tracking-tight text-white num">
                  13 Rules
                </div>
                <div className="text-xs sm:text-sm text-fg-2 text-right font-mono">
                  Deterministic R1–R13 Policy Engine
                </div>
              </div>

              <div className="py-7 flex items-baseline justify-between gap-4">
                <div className="font-mono text-4xl sm:text-5xl font-medium tracking-tight text-white num">
                  6 Tools
                </div>
                <div className="text-xs sm:text-sm text-fg-2 text-right font-mono">
                  Streamable JSON-RPC MCP at /api/mcp
                </div>
              </div>

              <div className="py-7 flex items-baseline justify-between gap-4">
                <div className="font-mono text-4xl sm:text-5xl font-medium tracking-tight text-white num">
                  {status?.solana?.slot
                    ? `#${status.solana.slot.toLocaleString()}`
                    : (status?.coingecko?.tier || "PRO").toUpperCase()}
                </div>
                <div className="text-xs sm:text-sm text-fg-2 text-right font-mono">
                  Live Solana Slot · CoinGecko Pro + Mem0
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Structured 4-Column Architectural Footer */}
      <footer className="relative z-10 border-t border-white/[0.07] bg-[#08090B]">
        <div className="max-w-[1320px] w-full mx-auto px-5 sm:px-8 pt-12 pb-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10">
            {/* Brand Column */}
            <div className="md:col-span-5 space-y-4">
              <Logo markSize={24} />
              <p className="text-xs sm:text-[13px] text-fg-2 leading-relaxed max-w-[38ch]">
                Versal pairs live CoinGecko Pro market data with Mem0 risk memory to bring verifiable pre-trade accountability to Solana AI agents. Built on CoinGecko API, Solana Mainnet &amp; Mem0.
              </p>
              <div className="inline-flex items-center gap-2 font-mono text-[11px] text-fg-3">
                <span className="size-1.5 rounded-full bg-mint shrink-0" />
                <span>CoinGecko Pro &amp; Mem0 Cloud Relayer</span>
              </div>
            </div>

            {/* Product Column */}
            <div className="md:col-span-2 space-y-3">
              <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white">
                Product
              </div>
              <ul className="space-y-2.5 text-xs text-fg-2">
                <li>
                  <Link href="/dashboard" className="hover:text-white transition-colors">
                    Arbiter Console
                  </Link>
                </li>
                <li>
                  <Link href="/radar" className="hover:text-white transition-colors">
                    Token Radar
                  </Link>
                </li>
                <li>
                  <Link href="/signals" className="hover:text-white transition-colors">
                    Agent Calls
                  </Link>
                </li>
                <li>
                  <Link href="/receipts" className="hover:text-white transition-colors">
                    Receipts &amp; Replay
                  </Link>
                </li>
                <li>
                  <Link href="/memory" className="hover:text-white transition-colors">
                    Memory Vault
                  </Link>
                </li>
                <li>
                  <Link href="/agents" className="hover:text-white transition-colors">
                    Agents &amp; MCP
                  </Link>
                </li>
              </ul>
            </div>

            {/* Resources Column */}
            <div className="md:col-span-2 space-y-3">
              <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white">
                Resources
              </div>
              <ul className="space-y-2.5 text-xs text-fg-2">
                <li>
                  <Link href="/how-it-works" className="hover:text-white transition-colors">
                    How It Works
                  </Link>
                </li>
                <li>
                  <Link href="/playground" className="hover:text-white transition-colors">
                    Agent Playground
                  </Link>
                </li>
                <li>
                  <a
                    href="/api/mcp"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-white transition-colors"
                  >
                    <span>MCP Server</span>
                    <ExternalLink className="size-3 text-fg-3" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://www.coingecko.com/en/api"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-white transition-colors"
                  >
                    <span>CoinGecko API</span>
                    <ExternalLink className="size-3 text-fg-3" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://mem0.ai"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-white transition-colors"
                  >
                    <span>Mem0 Platform</span>
                    <ExternalLink className="size-3 text-fg-3" />
                  </a>
                </li>
              </ul>
            </div>

            {/* Terminal Column */}
            <div className="md:col-span-3 md:justify-self-end space-y-3">
              <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white">
                Terminal
              </div>
              <ul className="space-y-2.5 text-xs text-fg-2">
                <li>
                  <Link href="/dashboard" className="text-white font-medium hover:text-mint transition-colors">
                    Open Console
                  </Link>
                </li>
                <li>
                  <Link href="/auth/signin" className="hover:text-white transition-colors">
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link href="/signals" className="hover:text-white transition-colors">
                    Log Agent Call
                  </Link>
                </li>
                <li>
                  <Link href="/radar" className="hover:text-white transition-colors">
                    Live Pool Radar
                  </Link>
                </li>
                <li>
                  <Link href="/agents" className="hover:text-white transition-colors">
                    Connect Claude / GPT
                  </Link>
                </li>
                <li>
                  <a
                    href="/api/v1/status"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-white transition-colors"
                  >
                    <span>API Status</span>
                    <ExternalLink className="size-3 text-fg-3" />
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-3 text-[11px] text-fg-3 font-mono">
            <span>© 2026 Versal. Verifiable Pre-Trade Arbiter for Solana AI Agents.</span>
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="text-fg-2 hover:text-white transition-colors"
            >
              Data by Coingecko API · Mem0 Risk Memory on Solana
            </a>
          </div>
        </div>
      </footer>
    </div>
    </GlossaryProvider>
  );
}
