"use client";

import * as React from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import {
  FourStepPipeline,
  GlossaryProvider,
  GlossaryStrip,
  GlossaryTerm,
  InteractiveArbiterDiagram,
  LiveRealExample,
  NextActionCards,
  WhatVersalDoesNotDo,
} from "@/components/how-it-works/HowItWorksExplainer";

export default function HowItWorksPage() {
  const { data: session } = useSession();

  return (
    <GlossaryProvider>
      <div className="min-h-[100dvh] obsidian-grid text-[#F4F5F7] flex flex-col justify-between relative overflow-hidden">
        {/* Top Utility Trust Strip (Tripwire-inspired) */}
        <div className="relative z-10 border-b border-white/[0.06] bg-[#08090B]/90">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] text-fg-3">
            <span>
              Fixed public rules (R1–R13) · Every number grounded in CoinGecko Pro · Every trade taken &amp; skipped logged to Mem0
            </span>
            <a href="#limits" className="text-fg-2 hover:text-white transition-colors">
              What Versal does not do →
            </a>
          </div>
        </div>

        {/* Navbar */}
        <header className="relative z-10 max-w-[1200px] w-full mx-auto px-5 sm:px-8 h-18 flex items-center justify-between gap-4 border-b border-white/[0.06]">
          <div className="flex items-center gap-4">
            <Link href="/" className="hover:opacity-90 transition-opacity">
              <Logo markSize={26} />
            </Link>
            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-1 font-mono text-[11px] text-fg-3 hover:text-white transition-colors"
            >
              <ArrowLeft className="size-3" />
              <span>Home</span>
            </Link>
          </div>

          <nav className="flex items-center gap-2 sm:gap-5">
            <Link
              href="/how-it-works"
              className="font-mono text-xs text-white underline underline-offset-4 px-2 py-1"
            >
              How It Works
            </Link>
            <Link
              href="/radar"
              className="hidden sm:inline-flex font-mono text-xs text-fg-2 hover:text-white transition-colors px-2 py-1"
            >
              Token Radar
            </Link>
            <Link
              href="/agents"
              className="hidden sm:inline-flex font-mono text-xs text-fg-2 hover:text-white transition-colors px-2 py-1"
            >
              MCP &amp; Agents
            </Link>
            <ThemeToggle />
            <Link
              href={session ? "/dashboard" : "/auth/signin?callbackUrl=/dashboard"}
              className="group btn-machined inline-flex items-center gap-2 rounded-full pl-4 pr-1.5 py-1.5 text-xs font-semibold"
            >
              <span>{session ? "Open Console" : "Sign In"}</span>
              <span className="size-6 rounded-full bg-[#090A0D] text-white inline-flex items-center justify-center">
                <ArrowRight className="size-3" />
              </span>
            </Link>
          </nav>
        </header>

        <main className="relative z-10 max-w-[1200px] w-full mx-auto px-5 sm:px-8 py-12 sm:py-16 space-y-16 sm:space-y-20">
          {/* Section 1: Plain-English Hero + Interactive Diagram */}
          <section className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-5">
              <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-mint">
                <ShieldCheck className="size-3.5" />
                <span>[ How It Works · In 60 Seconds ]</span>
              </div>

              <h1 className="text-3xl sm:text-4xl font-medium tracking-[-0.03em] leading-[1.08] text-white">
                Before an AI agent spends money on Solana, Versal checks if the pool is a trap.
              </h1>

              <p className="text-sm sm:text-[15px] text-fg-2 leading-relaxed">
                On Solana, any token trades against a{" "}
                <GlossaryTerm id="pool">liquidity pool</GlossaryTerm>—like the cash drawer at a
                currency-exchange counter. An AI trading bot can lose capital in a single click if
                it buys a <GlossaryTerm id="copycat">copycat mint</GlossaryTerm>, hits massive{" "}
                <GlossaryTerm id="slippage">slippage</GlossaryTerm> in a shallow pool, or buys a
                token whose creator still holds{" "}
                <GlossaryTerm id="freeze">freeze authority</GlossaryTerm>.
              </p>

              <p className="text-sm sm:text-[15px] text-fg-2 leading-relaxed">
                Versal sits right in front of execution over{" "}
                <GlossaryTerm id="mcp">MCP</GlossaryTerm> or REST. It checks live CoinGecko Pro data
                against 13 deterministic rules, issues a tamper-proof{" "}
                <GlossaryTerm id="receipt">SHA-256 receipt</GlossaryTerm>, and uses{" "}
                <GlossaryTerm id="mem0">Mem0</GlossaryTerm> as a verifiable record of{" "}
                <strong className="text-white">
                  every trade the agent takes and every trade it skips
                </strong>
                .
              </p>
            </div>

            <div className="lg:col-span-7 min-w-0">
              <InteractiveArbiterDiagram />
            </div>
          </section>

          {/* Clickable Plain-English Glossary Strip */}
          <section className="pt-2">
            <GlossaryStrip />
          </section>

          {/* Section 2: 4-Step Pipeline */}
          <section className="space-y-6 pt-8 border-t border-white/[0.07]">
            <div className="space-y-2 max-w-2xl">
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-fg-3">
                [ Every Pre-Trade Check ]
              </div>
              <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-white">
                What Versal does in under a second.
              </h2>
              <p className="text-sm text-fg-2 leading-relaxed">
                No hardcoded token allowlists, no black-box LLM decisions. Every check automatically
                adapts to whether the token is a regulated RWA, an established utility token (like
                JUP), or a fresh long-tail memecoin.
              </p>
            </div>
            <FourStepPipeline />
          </section>

          {/* Section 3: 3-Tier Asset Classification Explained Simply */}
          <section className="space-y-6 pt-8 border-t border-white/[0.07]">
            <div className="space-y-2 max-w-2xl">
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-fg-3">
                [ Smart Asset Tiers ]
              </div>
              <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-white">
                Why a utility token like JUP isn&apos;t judged like a 2-hour memecoin.
              </h2>
              <p className="text-sm text-fg-2 leading-relaxed">
                Versal auto-classifies every token strictly from live CoinGecko Pro data—never a
                manual list—so rules stay strict where rug risk is real without false alarms on
                established assets.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="terminal-panel p-5 space-y-2.5">
                <span className="inline-block rounded border border-sky-400/35 bg-sky-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-300 uppercase">
                  Tier 1 · Tokenized RWA
                </span>
                <h3 className="text-sm font-semibold text-white">
                  Stocks, ETFs &amp; Treasuries (e.g. TSLAx, USDY)
                </h3>
                <p className="text-xs text-fg-2 leading-relaxed">
                  Detected via CoinGecko&apos;s RWA registry. Regulated issuers legally keep mint &amp;
                  freeze switches for share creation and compliance, so Rules R4/R5 apply an
                  explicit RWA exemption.
                </p>
              </div>

              <div className="terminal-panel p-5 space-y-2.5">
                <span className="inline-block rounded border border-emerald-400/35 bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 uppercase">
                  Tier 2 · Established Utility
                </span>
                <h3 className="text-sm font-semibold text-white">
                  Mature Multi-Pool Assets (e.g. JUP, SOL, RAY)
                </h3>
                <p className="text-xs text-fg-2 leading-relaxed">
                  CoinGecko-listed tokens with deep multi-pool liquidity (&ge;$1M), mature pools,
                  and broad holder bases. Liquidity checks total depth across pools, and normal
                  arb-bot rotation (R11) is advisory rather than a false CAUTION.
                </p>
              </div>

              <div className="terminal-panel p-5 space-y-2.5">
                <span className="inline-block rounded border border-amber-400/35 bg-amber-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300 uppercase">
                  Tier 3 · Long-Tail / Memecoin
                </span>
                <h3 className="text-sm font-semibold text-white">
                  Fresh Launches &amp; High-Risk Pairs
                </h3>
                <p className="text-xs text-fg-2 leading-relaxed">
                  Full rug guardrails active: Shell-Token VETO (&ge;$1M cap with &lt;100 holders),
                  strict dev &amp; top-10 concentration, smart-money exit warnings, 48h OHLCV
                  volume-collapse &amp; dump detection, and active LP drain monitoring.
                </p>
              </div>
            </div>
          </section>

          {/* Section 4: A Real Example (Live from Versal Receipts) */}
          <section className="space-y-6 pt-8 border-t border-white/[0.07]">
            <div className="space-y-2 max-w-2xl">
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-fg-3">
                [ A Real Example · Live Proof ]
              </div>
              <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-white">
                Step by step, from a live Versal receipt.
              </h2>
              <p className="text-sm text-fg-2 leading-relaxed">
                This is pulled live from Versal&apos;s receipt chain right now—click the button below
                to recompute its SHA-256 hash and run a tamper test directly in your browser.
              </p>
            </div>
            <LiveRealExample />
          </section>

          {/* Section 5: What Versal Does NOT Do */}
          <section id="limits" className="space-y-6 pt-8 border-t border-white/[0.07]">
            <div className="space-y-2 max-w-2xl">
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-fg-3">
                [ Boundaries &amp; Honesty ]
              </div>
              <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-white">
                What Versal does not do.
              </h2>
              <p className="text-sm text-fg-2 leading-relaxed">
                Clear limits prevent false confidence. Here is where Versal&apos;s guarantee stops.
              </p>
            </div>
            <WhatVersalDoesNotDo />
          </section>

          {/* Section 6: Next Steps */}
          <section className="space-y-6 pt-8 border-t border-white/[0.07]">
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-fg-3">
              [ Next ]
            </div>
            <NextActionCards />
          </section>
        </main>

        <footer className="relative z-10 border-t border-white/[0.07] bg-[#08090B]">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-6 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-fg-3">
            <span>© 2026 Versal · Verifiable Pre-Trade Arbiter for Solana AI Agents</span>
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="text-fg-2 hover:text-white transition-colors"
            >
              Data by Coingecko API · Mem0 Risk Memory on Solana
            </a>
          </div>
        </footer>
      </div>
    </GlossaryProvider>
  );
}
