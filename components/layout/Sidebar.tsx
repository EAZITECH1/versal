"use client";

import * as React from "react";
import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  ShieldCheck,
  Terminal,
  Radar,
  Bot,
  FileCheck2,
  Database,
  Play,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Arbiter Console", icon: ShieldCheck },
  { href: "/signals", label: "Verified Signals", icon: Terminal },
  { href: "/radar", label: "Token Radar", icon: Radar },
  { href: "/agents", label: "Agents & MCP", icon: Bot },
  { href: "/receipts", label: "Receipts & Replay", icon: FileCheck2 },
  { href: "/memory", label: "Memory Vault", icon: Database },
  { href: "/playground", label: "Agent Playground", icon: Play },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside
      aria-label="Primary navigation"
      className="flex h-full w-14 sm:w-16 lg:w-[228px] shrink-0 flex-col justify-between bg-[#0A0B0E] border-r border-white/[0.07] py-5 px-2 sm:px-2.5 lg:px-4 select-none"
    >
      <div>
        <Link
          href="/"
          className="flex items-center gap-2.5 px-2 lg:px-2.5 pb-7 focus-visible:outline-electric-hi"
        >
          <LogoMark size={26} id="sidebarLogoMark" />
          <span className="hidden lg:inline text-[15px] font-semibold tracking-[0.06em] uppercase text-white">
            Versal
          </span>
        </Link>

        <div className="hidden lg:block px-2.5 pb-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-fg-3">
          [ ARBITER ]
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-current={isActive ? "page" : undefined}
                className="relative block rounded-xl focus-visible:outline-electric-hi"
              >
                {isActive && (
                  <motion.div
                    layoutId="versalActiveNav"
                    transition={{ type: "spring", stiffness: 320, damping: 30 }}
                    className="absolute inset-0 rounded-xl axon-nav-active"
                  />
                )}
                <div
                  className={cn(
                    "relative z-10 flex items-center justify-center lg:justify-start gap-2.5 px-2.5 lg:px-3 py-2.5 text-[13px] font-medium transition-colors rounded-xl",
                    isActive
                      ? "text-[#090A0D] font-semibold"
                      : "text-fg-2 hover:text-white hover:bg-white/[0.04]"
                  )}
                >
                  <Icon
                    strokeWidth={1.75}
                    className={cn(
                      "size-4 shrink-0",
                      isActive ? "text-[#090A0D]" : "text-fg-2"
                    )}
                  />
                  <span className="hidden lg:inline truncate">{item.label}</span>
                </div>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* AXON Bottom-Left Arbiter Engine Module */}
      <div className="hidden lg:block space-y-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#111318] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white">
              <ShieldCheck className="size-3.5 text-mint" strokeWidth={1.75} />
              <span>Arbiter Engine</span>
            </span>
            <span className="rounded border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-300 tracking-wider">
              ONLINE
            </span>
          </div>

          <div className="flex items-center justify-between font-mono text-[10.5px]">
            <span className="text-fg-3">Policy Guard</span>
            <span className="text-white font-semibold num">11 / 11 Rules</span>
          </div>

          <div className="h-2 w-full rounded bg-[#08090B] border border-white/[0.07] overflow-hidden p-[1px]">
            <div className="hatched-bar h-full w-full rounded-[3px]" />
          </div>

          <p className="text-[10px] leading-snug text-fg-3">
            Deterministic rules + Mem0 recall before execution.
          </p>
        </div>

        <a
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-between px-1 text-[10px] font-mono text-fg-3 hover:text-white transition-colors"
        >
          <span>Data by Coingecko API</span>
          <span className="size-1.5 rounded-full bg-mint" />
        </a>
      </div>
    </aside>
  );
}
