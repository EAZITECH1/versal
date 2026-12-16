"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Database,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  X,
  BookOpen,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { VerdictBadge } from "@/components/arbiter/VerdictBadge";
import { cn, formatUsd, shortAddress } from "@/lib/utils";
import type { Receipt } from "@/lib/arbiter/types";

export interface GlossaryEntry {
  id: string;
  label: string;
  plain: string;
  analogy: string;
  technical: string;
}

export const VERSAL_GLOSSARY: Record<string, GlossaryEntry> = {
  pool: {
    id: "pool",
    label: "Liquidity Pool",
    plain:
      "A shared pot of money on a Solana exchange holding a token on one side and SOL or USDC on the other so buyers and sellers can trade instantly.",
    analogy:
      "Think of a currency-exchange cash drawer: if the drawer only has $30K in it and an AI bot tries to buy $25K at once, the price spikes against the bot—or if the creator empties the drawer, nobody can sell.",
    technical:
      "Solana AMM / CLMM / DLMM pool (Raydium, Meteora, Orca, PumpSwap) measured via CoinGecko Pro reserve_in_usd and liquidity_events.",
  },
  slippage: {
    id: "slippage",
    label: "Slippage",
    plain:
      "How much worse the actual execution price gets compared to the quoted price because your trade is too large for the pool.",
    analogy:
      "Like buying every bottle of water at a tiny airport kiosk—the first bottle costs $2, the last ones cost $8.",
    technical:
      "Constant-product price impact estimate Δx / (R + Δx) evaluated against the agent's configurable maxSlippagePct mandate (default 5%).",
  },
  copycat: {
    id: "copycat",
    label: "Copycat Mint",
    plain:
      "A fake token using the exact same ticker symbol (like JUP or BONK) as a real project, designed to trick AI agents that search by name instead of contract address.",
    analogy:
      "Anyone can print a counterfeit coupon labeled 'JUP'—only checking the real serial number (mint address) and pool depth tells them apart.",
    technical:
      "SPL token mint address disambiguated via CoinGecko /onchain/search/pools lookalike liquidity comparison (Rule R1).",
  },
  freeze: {
    id: "freeze",
    label: "Freeze Authority",
    plain:
      "A special admin switch on a Solana token that lets the creator lock buyers' wallets so they can buy the token but can never sell it.",
    analogy:
      "Buying concert tickets where the seller keeps a master switch that can invalidate your ticket at the gate (except regulated stocks/RWAs, where compliance locks are legally required).",
    technical:
      "SPL Mint freezeAuthority checked via CoinGecko /tokens/{mint}/info with direct Solana Mainnet RPC fallback (Rule R5, RWA-aware).",
  },
  receipt: {
    id: "receipt",
    label: "SHA-256 Receipt",
    plain:
      "A tamper-proof digital fingerprint of the exact market snapshot, rules, verdict, and live Solana block slot at the moment Versal made its decision.",
    analogy:
      "Like a wax-sealed notary stamp: if anyone later changes even one number in the trade log, the seal breaks instantly in any browser.",
    technical:
      "Canonical JSON SHA-256 digest chained to prevHash and verified client-side via WebCrypto API at /verify/[id].",
  },
  mem0: {
    id: "mem0",
    label: "Mem0 Risk Memory",
    plain:
      "A persistent, verifiable memory layer that records every trade an AI agent takes and every trade it skips—plus past rugs, policy breaches, and 24h trade outcomes.",
    analogy:
      "Instead of an agent waking up with amnesia every session, Mem0 gives it a permanent black-box flight recorder that automatically warns or blocks repeat traps.",
    technical:
      "Mem0 Cloud (infer: false) with structured metadata (mint, receipt_hash, severity, kind) and v2 metadata filters queried by Rule R10.",
  },
  mcp: {
    id: "mcp",
    label: "MCP (/api/mcp)",
    plain:
      "A standard plug-in protocol that lets AI assistants like Claude, ChatGPT, Cursor, or custom trading bots call Versal automatically before executing a trade.",
    analogy:
      "Like a USB-C port for AI tools—plug in one URL and any AI agent immediately knows how to run pre-trade checks and report executions.",
    technical:
      "Streamable HTTP JSON-RPC 2.0 Model Context Protocol endpoint exposing 6 tools at https://versal-ai.vercel.app/api/mcp.",
  },
};

const GlossaryContext = React.createContext<{
  openTerm: (id: string) => void;
}>({ openTerm: () => {} });

export function GlossaryProvider({ children }: { children: React.ReactNode }) {
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const entry = activeId ? VERSAL_GLOSSARY[activeId] : null;

  return (
    <GlossaryContext.Provider value={{ openTerm: (id) => setActiveId(id) }}>
      {children}
      <Dialog open={Boolean(entry)} onOpenChange={(o) => !o && setActiveId(null)}>
        <DialogContent className="max-w-lg">
          {entry && (
            <>
              <div className="space-y-1.5 pr-6">
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-mint">
                  [ Plain-English Glossary ]
                </div>
                <DialogTitle className="text-xl font-medium text-white pt-1">
                  {entry.label}
                </DialogTitle>
                <DialogDescription className="text-sm text-fg-2 leading-relaxed pt-1">
                  {entry.plain}
                </DialogDescription>
              </div>

              <div className="space-y-3 pt-2">
                <div className="rounded-xl border border-white/[0.08] bg-[#08090B] p-3.5 text-xs text-white/90 italic leading-relaxed">
                  &ldquo;{entry.analogy}&rdquo;
                </div>
                <div className="space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-fg-3">
                    Technical Detail
                  </div>
                  <p className="font-mono text-[11px] text-fg-2 leading-relaxed">
                    {entry.technical}
                  </p>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </GlossaryContext.Provider>
  );
}

export function GlossaryTerm({
  id,
  children,
}: {
  id: keyof typeof VERSAL_GLOSSARY;
  children: React.ReactNode;
}) {
  const { openTerm } = React.useContext(GlossaryContext);
  return (
    <button
      type="button"
      onClick={() => openTerm(id)}
      className="inline underline decoration-dotted decoration-mint/70 underline-offset-4 hover:decoration-solid text-white font-medium cursor-pointer transition-colors"
    >
      {children}
    </button>
  );
}

/**
 * Tripwire-inspired interactive 2-state visual diagram:
 * Lets a brand-new user toggle between an unchecked AI bot and a Versal-gated AI bot.
 */
export function InteractiveArbiterDiagram() {
  const [mode, setMode] = React.useState<"without" | "with">("without");
  const isProtected = mode === "with";

  return (
    <div className="double-bezel min-w-0">
      <div className="double-bezel-core p-4 sm:p-5 space-y-4">
        {/* Segmented Pill Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-full border border-white/[0.1] bg-[#08090B] p-1">
            <button
              type="button"
              onClick={() => setMode("without")}
              className={cn(
                "rounded-full px-3 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer",
                !isProtected
                  ? "bg-rose-500/20 text-rose-300 border border-rose-400/40"
                  : "text-fg-2 hover:text-white border border-transparent"
              )}
            >
              Without Versal
            </button>
            <button
              type="button"
              onClick={() => setMode("with")}
              className={cn(
                "rounded-full px-3 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer",
                isProtected
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                  : "text-fg-2 hover:text-white border border-transparent"
              )}
            >
              With Versal Gate
            </button>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-fg-3">
            Interactive Example · Click to Compare
          </span>
        </div>

        {/* 3-Node Visual Flow */}
        <div className="rounded-xl border border-white/[0.08] bg-[#08090B] p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch">
            {/* Step 1: Agent Intent */}
            <div className="min-w-0 rounded-lg border border-white/[0.09] bg-[#111318] p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-fg-3">
                  1 · AI Agent
                </span>
                <Bot className="size-3.5 text-fg-2 shrink-0" />
              </div>
              <div className="font-mono text-xs font-semibold text-white break-words">
                BUY $25,000
              </div>
              <p className="text-[11px] text-fg-2 leading-snug">
                Chases a trending Solana ticker on a $38K thin pool.
              </p>
            </div>

            {/* Step 2: Gate */}
            <div
              className={cn(
                "min-w-0 rounded-lg border p-3 space-y-1.5 transition-colors",
                isProtected
                  ? "border-emerald-400/40 bg-emerald-500/[0.08]"
                  : "border-dashed border-rose-400/40 bg-rose-500/[0.06]"
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-fg-3">
                  2 · Pre-Trade Gate
                </span>
                {isProtected ? (
                  <ShieldCheck className="size-3.5 text-emerald-300 shrink-0" />
                ) : (
                  <ShieldAlert className="size-3.5 text-rose-300 shrink-0" />
                )}
              </div>
              <div
                className={cn(
                  "font-mono text-xs font-semibold break-words",
                  isProtected ? "text-emerald-300" : "text-rose-300"
                )}
              >
                {isProtected ? "VERSAL: VETO (0.8s)" : "NO VERIFICATION"}
              </div>
              <p className="text-[11px] text-fg-2 leading-snug">
                {isProtected
                  ? "13 CoinGecko + Mem0 rules flag ~39.7% slippage & thin pool."
                  : "Bot signs swap blindly with zero liquidity or authority check."}
              </p>
            </div>

            {/* Step 3: Outcome */}
            <div
              className={cn(
                "min-w-0 rounded-lg border p-3 space-y-1.5 transition-colors",
                isProtected
                  ? "border-sky-400/35 bg-sky-500/[0.07]"
                  : "border-rose-400/40 bg-rose-500/[0.08]"
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-fg-3">
                  3 · Outcome
                </span>
                {isProtected ? (
                  <Database className="size-3.5 text-sky-300 shrink-0" />
                ) : (
                  <X className="size-3.5 text-rose-300 shrink-0" />
                )}
              </div>
              <div
                className={cn(
                  "font-mono text-xs font-semibold break-words",
                  isProtected ? "text-sky-300" : "text-rose-300"
                )}
              >
                {isProtected ? "BLOCKED + PROVED" : "CAPITAL BURNED"}
              </div>
              <p className="text-[11px] text-fg-2 leading-snug">
                {isProtected
                  ? "Skip logged to Mem0 + SHA-256 receipt sealed at Solana slot."
                  : "Immediate slippage loss—and no proof why the bot traded."}
              </p>
            </div>
          </div>

          {/* Capital Integrity Meter (Tripwire bar style) */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between font-mono text-[10.5px]">
              <span className="uppercase tracking-wider text-fg-3">
                Agent Capital Protected
              </span>
              <span
                className={cn(
                  "font-semibold",
                  isProtected ? "text-emerald-300" : "text-rose-300"
                )}
              >
                {isProtected ? "100% protected · $0 lost" : "Severe loss · ~39.7% instant slippage"}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500 ease-out",
                  isProtected ? "w-full bg-emerald-400" : "w-[36%] bg-rose-500"
                )}
              />
            </div>
          </div>
        </div>

        <p className="text-xs text-fg-2 leading-relaxed">
          {isProtected ? (
            <>
              <strong className="text-white">With Versal:</strong> Every proposed swap passes through
              13 live CoinGecko + Mem0 rules first. Both executed trades and blocked skips are written
              to <GlossaryTerm id="mem0">Mem0</GlossaryTerm> with a verifiable{" "}
              <GlossaryTerm id="receipt">SHA-256 receipt</GlossaryTerm>.
            </>
          ) : (
            <>
              <strong className="text-white">Without Versal:</strong> An autonomous bot can confuse a{" "}
              <GlossaryTerm id="copycat">copycat mint</GlossaryTerm>, hit a thin{" "}
              <GlossaryTerm id="pool">liquidity pool</GlossaryTerm>, or buy a token with active{" "}
              <GlossaryTerm id="freeze">freeze authority</GlossaryTerm>—burning funds in one swap.
            </>
          )}
        </p>
      </div>
    </div>
  );
}

/**
 * 4-Step Pipeline (Reads -> Classifies & Checks -> Decides -> Proves & Remembers)
 */
export function FourStepPipeline() {
  const steps = [
    {
      num: "1",
      title: "Reads",
      body: (
        <>
          Pulls live Solana <GlossaryTerm id="pool">pool</GlossaryTerm> depth, 48h OHLCV candles,
          mint/freeze flags, LP-adjusted holders, active LP drains, and top traders from CoinGecko
          Pro + Solana RPC—plus prior history from <GlossaryTerm id="mem0">Mem0</GlossaryTerm>.
        </>
      ),
    },
    {
      num: "2",
      title: "Classifies & Checks",
      body: (
        <>
          Auto-classifies every token into <strong>Tokenized RWA</strong>,{" "}
          <strong>Established Utility</strong> (like JUP), or <strong>Long-Tail / Memecoin</strong>{" "}
          from live CoinGecko data, then evaluates 13 rules (<code className="font-mono text-white">R1–R13</code>) and a{" "}
          <code className="font-mono text-white">0–100</code> Safety Score.
        </>
      ),
    },
    {
      num: "3",
      title: "Decides",
      body: (
        <>
          Pure deterministic code returns{" "}
          <span className="font-mono text-emerald-300 font-semibold">APPROVE</span>,{" "}
          <span className="font-mono text-amber-300 font-semibold">CAUTION</span>, or{" "}
          <span className="font-mono text-rose-300 font-semibold">VETO</span>, keeping structural
          safety separate from short-term timing advisories. The AI only writes the summary.
        </>
      ),
    },
    {
      num: "4",
      title: "Proves & Remembers",
      body: (
        <>
          Seals a chained <GlossaryTerm id="receipt">SHA-256 receipt</GlossaryTerm> stamped with the
          live Solana slot, and writes <strong>every trade the agent takes and every trade it skips</strong>{" "}
          into <GlossaryTerm id="mem0">Mem0 Cloud</GlossaryTerm> so any past action can be audited.
        </>
      ),
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {steps.map((s) => (
        <div key={s.num} className="terminal-panel p-5 space-y-3 flex flex-col">
          <div className="flex items-center gap-2.5">
            <span className="size-6 rounded-full border border-white/15 bg-white/[0.05] font-mono text-xs font-semibold text-white inline-flex items-center justify-center">
              {s.num}
            </span>
            <h3 className="text-sm font-semibold text-white">{s.title}</h3>
          </div>
          <p className="text-xs text-fg-2 leading-relaxed">{s.body}</p>
        </div>
      ))}
    </div>
  );
}

/**
 * Live 3-Column Real Receipt Timeline ("A real one, step by step")
 */
export function LiveRealExample() {
  const [receipt, setReceipt] = React.useState<Receipt | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetch("/api/v1/receipts?limit=8")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list: Receipt[] = d?.receipts || [];
        const preferred =
          list.find((r) => r.verdict === "VETO" && r.snapshot?.pool) ||
          list.find((r) => r.snapshot?.pool) ||
          list[0] ||
          null;
        setReceipt(preferred);
      })
      .catch(() => null)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="terminal-panel p-5 space-y-3">
            <div className="skeleton h-3 w-28 rounded" />
            <div className="skeleton h-5 w-40 rounded" />
            <div className="skeleton h-16 w-full rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (!receipt) {
    return (
      <div className="terminal-panel p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-sm font-medium text-white">No live receipts recorded yet</div>
          <p className="text-xs text-fg-2">
            Run a 1-click live check in the Arbiter Console to generate your first SHA-256 receipt.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="btn-cobalt inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold"
        >
          <span>Run Live Check</span>
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
    );
  }

  const passCount = receipt.rules.filter((r) => r.status === "pass").length;
  const warnCount = receipt.rules.filter((r) => r.status === "warn").length;
  const failCount = receipt.rules.filter((r) => r.status === "fail").length;
  const accentRule =
    receipt.verdict === "VETO"
      ? "border-t-rose-400"
      : receipt.verdict === "CAUTION"
      ? "border-t-amber-400"
      : "border-t-emerald-400";

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Column 1: Intent */}
        <div className="terminal-panel border-t-2 border-t-white/40 p-5 space-y-2.5">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-fg-3">
            01 · Proposed Trade
          </div>
          <div className="font-mono text-base font-semibold text-white num">
            {receipt.intent.side.toUpperCase()} {formatUsd(receipt.intent.sizeUsd)} ·{" "}
            {receipt.token?.symbol || receipt.intent.token}
          </div>
          <p className="text-xs text-fg-2 leading-relaxed">
            Agent <code className="font-mono text-white">{receipt.agentId}</code> submitted this
            intent at Solana slot{" "}
            <strong className="font-mono text-white num">
              #{receipt.solana.slot?.toLocaleString() || "live"}
            </strong>
            {receipt.token?.mint ? (
              <>
                {" "}for mint <code className="font-mono text-white">{shortAddress(receipt.token.mint, 5, 5)}</code>.
              </>
            ) : "."}
          </p>
        </div>

        {/* Column 2: What Versal Found */}
        <div className={cn("terminal-panel border-t-2 p-5 space-y-2.5", accentRule)}>
          <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-fg-3">
            02 · What Versal Caught
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <VerdictBadge verdict={receipt.verdict} />
            {receipt.snapshot?.safetyScore && (
              <span className="font-mono text-xs text-white num">
                {receipt.snapshot.safetyScore.total}/100
              </span>
            )}
          </div>
          <p className="text-xs text-fg-2 leading-relaxed">
            {receipt.reasons[0] || receipt.explanation}
          </p>
          <div className="font-mono text-[10.5px] text-fg-3 pt-1">
            {passCount} pass · {warnCount} warn · {failCount} fail
            {receipt.snapshot?.pool?.reserveUsd
              ? ` · Pool ${formatUsd(receipt.snapshot.pool.reserveUsd, { compact: true })}`
              : ""}
          </div>
        </div>

        {/* Column 3: Verifiable Proof */}
        <div className="terminal-panel border-t-2 border-t-sky-400/60 border-dashed p-5 space-y-2.5">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-fg-3">
            03 · Verifiable Proof &amp; Mem0
          </div>
          <div className="font-mono text-xs text-white break-all">
            SHA-256: {receipt.hash.slice(0, 20)}…
          </div>
          <p className="text-xs text-fg-2 leading-relaxed">
            Stored in Mem0 Cloud (
            <code className="font-mono text-sky-300">
              {receipt.mem0Decision?.id ? receipt.mem0Decision.id.slice(0, 14) + "…" : "recorded"}
            </code>
            ) and chained to receipt #{Math.max(0, receipt.seq - 1)} so any retroactive edit breaks
            verification.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-fg-2">
          <span className="glass-pill rounded-full px-3 py-1">
            Receipt {receipt.id}
          </span>
          {receipt.token?.assetTierLabel && (
            <span className="glass-pill rounded-full px-3 py-1">
              Tier: {receipt.token.assetTierLabel}
            </span>
          )}
          <span className="glass-pill rounded-full px-3 py-1">
            Data by Coingecko API
          </span>
        </div>

        <Link
          href={`/verify/${receipt.id}`}
          className="btn-machined inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold"
        >
          <CheckCircle2 className="size-3.5" />
          <span>Inspect this receipt &amp; run tamper test</span>
          <ExternalLink className="size-3" />
        </Link>
      </div>
    </div>
  );
}

/**
 * Tripwire-style 2x2 Epistemic Honesty Grid ("What Versal does not do")
 */
export function WhatVersalDoesNotDo() {
  const items = [
    {
      title: "It never holds your wallet or private keys.",
      body: "Versal is zero-custody by default. Position-cap checks (Rule R9) and on-chain breach audits only ever read a public Solana address.",
    },
    {
      title: "It does not predict prices or give financial advice.",
      body: "Versal answers one question: can this trade be entered and exited safely without walking into a trap? It never promises a token will go up.",
    },
    {
      title: "The AI never decides the verdict.",
      body: "Every APPROVE, CAUTION, or VETO is computed strictly by deterministic rules (R1–R13) over live CoinGecko, Solana RPC, and Mem0 data. AI only narrates.",
    },
    {
      title: "APPROVE does not guarantee a winning trade.",
      body: "A safe pool can still drop in normal market volatility. When a trade loses money, Dispute Replay proves whether the market moved or the agent breached policy.",
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {items.map((item) => (
        <div key={item.title} className="terminal-panel p-5 flex items-start gap-3.5">
          <span className="size-6 rounded-md border border-rose-400/30 bg-rose-500/10 text-rose-300 font-mono text-sm font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
            ×
          </span>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-white">{item.title}</h3>
            <p className="text-xs text-fg-2 leading-relaxed">{item.body}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * 3-Card "Next" Navigation Strip
 */
export function NextActionCards() {
  const cards = [
    {
      href: "/dashboard",
      title: "Check any Solana token live",
      desc: "Search any ticker or mint address, pick a USD or SOL size, and run all 13 rules in one click.",
    },
    {
      href: "/playground",
      title: "Watch 1-click trap demos",
      desc: "Test a blue-chip utility token (JUP), a tokenized stock RWA (TSLAx), and a real thin-pool trap live.",
    },
    {
      href: "/agents",
      title: "Connect your AI agent",
      desc: "Plug Versal's 6-tool MCP server (/api/mcp) into Claude, ChatGPT, Cursor, or your own trading bot.",
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {cards.map((c) => (
        <Link
          key={c.href}
          href={c.href}
          className="group terminal-panel p-5 flex flex-col justify-between gap-4 hover:border-white/20 transition-colors"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">{c.title}</h3>
              <ArrowRight className="size-4 text-fg-3 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
            </div>
            <p className="text-xs text-fg-2 leading-relaxed">{c.desc}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}

/**
 * Compact Glossary Grid for the /how-it-works page
 */
export function GlossaryStrip() {
  const { openTerm } = React.useContext(GlossaryContext);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-fg-3 mr-1">
        <BookOpen className="size-3.5 text-mint" />
        <span>Click any term to learn in plain English:</span>
      </span>
      {Object.values(VERSAL_GLOSSARY).map((g) => (
        <button
          key={g.id}
          type="button"
          onClick={() => openTerm(g.id)}
          className="glass-pill rounded-full px-3 py-1 font-mono text-[11px] text-white hover:bg-white/[0.08] cursor-pointer"
        >
          {g.label}
        </button>
      ))}
    </div>
  );
}
