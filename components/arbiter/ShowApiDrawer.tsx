"use client";

import * as React from "react";
import { Code2, ChevronDown, ChevronUp } from "lucide-react";
import type { ApiTrace } from "@/lib/arbiter/types";
import { cn } from "@/lib/utils";

export function ShowApiDrawer({
  traces = [],
  title = "Show the API",
  defaultOpen = false,
}: {
  traces?: ApiTrace[];
  title?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = React.useState(defaultOpen);

  if (!traces || traces.length === 0) return null;

  return (
    <div className="terminal-panel overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-white/[0.03] transition-colors cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-white min-w-0">
          <Code2 className="size-3.5 text-electric-hi shrink-0" strokeWidth={1.75} />
          <span className="font-mono uppercase tracking-wider text-[11px]">{title}</span>
          <span className="rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-fg-2 num">
            {traces.length} call{traces.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-fg-3 font-mono shrink-0">
          <span>Data by Coingecko API</span>
          {open ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
        </div>
      </button>

      {open && (
        <div className="border-t border-white/[0.08] divide-y divide-white/[0.06]">
          {traces.map((t, idx) => (
            <div
              key={`${t.endpoint}-${idx}`}
              className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider border",
                      t.provider === "coingecko"
                        ? "bg-emerald-500/12 text-emerald-300 border-emerald-400/25"
                        : t.provider === "solana-rpc"
                        ? "bg-blue-500/12 text-blue-300 border-blue-400/25"
                        : "bg-sky-500/12 text-sky-300 border-sky-400/25"
                    )}
                  >
                    {t.provider}
                  </span>
                  <span className="rounded bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9px] text-fg-2">
                    {t.tier}
                  </span>
                  <code className="text-white/90 break-all font-mono text-[10.5px]">
                    {t.endpoint}
                  </code>
                </div>
                <div className="text-fg-3">{t.summary}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono text-[10px] text-fg-2 num">
                <span className="rounded border border-white/10 px-2 py-0.5 bg-[#090B0F]">
                  {String(t.status)}
                </span>
                <span>{t.durationMs}ms</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
