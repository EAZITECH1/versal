"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Bot, FileCheck2, Play, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

const TOUR_STEPS = [
  {
    num: "01",
    href: "/dashboard",
    title: "Check Any Solana Trade",
    desc: "Search any token (⌘K), enter USD or SOL amount, and run all 13 live CoinGecko + Mem0 rules.",
    icon: ShieldCheck,
    accent: "text-mint",
  },
  {
    num: "02",
    href: "/playground",
    title: "Try 1-Click Live Traps",
    desc: "Watch Versal block a real thin-pool slippage trap, exempt a tokenized stock (TSLAx), and recall past VETOs from Mem0.",
    icon: Play,
    accent: "text-emerald-300",
  },
  {
    num: "03",
    href: "/receipts",
    title: "Audit & Tamper-Test Receipts",
    desc: "Replay verdicts, simulate a bot ignoring a VETO, and test browser SHA-256 tamper detection.",
    icon: FileCheck2,
    accent: "text-sky-300",
  },
  {
    num: "04",
    href: "/agents",
    title: "Connect Claude, ChatGPT or Your Bot",
    desc: "Test all 6 live MCP tools in one click or copy your API key & MCP URL.",
    icon: Bot,
    accent: "text-white",
  },
];

export function GuidedTourModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(94vw,540px)] max-w-[540px] max-h-[88dvh] overflow-y-auto scroll-panel rounded-2xl border border-white/[0.12] bg-[#0D0F13] p-4 sm:p-5 space-y-3 outline-none focus:outline-none focus-visible:outline-none">
        <div className="space-y-1 pr-7">
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-mint">
            [ 60-SECOND WALKTHROUGH ]
          </div>
          <DialogTitle className="text-base sm:text-lg font-semibold tracking-tight text-white">
            How to Use Versal
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed text-fg-2">
            Versal is a safety gate between an AI trading agent and a Solana DEX swap. Follow these 4 steps to test everything live:
          </DialogDescription>
        </div>

        <div className="space-y-2">
          {TOUR_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <Link
                key={step.num}
                href={step.href}
                onClick={() => onOpenChange(false)}
                className="group flex items-start justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#08090B] p-2.5 sm:p-3 hover:border-white/25 hover:bg-white/[0.03] transition-colors"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="size-7 rounded-lg border border-white/[0.08] bg-[#12151B] flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className={`size-3.5 ${step.accent}`} strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <span className="font-mono text-[10.5px] text-fg-3">{step.num}</span>
                      <span>·</span>
                      <span>{step.title}</span>
                    </div>
                    <p className="text-[11px] leading-snug text-fg-2">
                      {step.desc}
                    </p>
                  </div>
                </div>
                <ArrowRight className="size-3.5 text-fg-3 group-hover:text-white shrink-0 mt-1 transition-transform group-hover:translate-x-0.5" />
              </Link>
            );
          })}
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#08090B] px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px]">
          <span className="text-fg-3 uppercase">Verdict Key:</span>
          <span className="text-emerald-300">
            <strong>APPROVE</strong> clear to execute
          </span>
          <span className="text-fg-3">·</span>
          <span className="text-amber-300">
            <strong>CAUTION</strong> elevated risk
          </span>
          <span className="text-fg-3">·</span>
          <span className="text-rose-300">
            <strong>VETO</strong> blocked by mandate
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
