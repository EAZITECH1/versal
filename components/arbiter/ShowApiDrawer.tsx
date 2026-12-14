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
    <div className="rounded-2xl border border-white/10 bg-white/[0.02] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-white/[0.03] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 text-xs font-medium text-white">
          <Code2 className="size-3.5 text-electric" />
          <span>{title}</span>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-fg-2 num">
            {traces.length} call{traces.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-fg-3">
          <span>Data by Coingecko API</span>
          {open ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
        </div>
      </button>

      {open && (
        <div className="border-t border-white/10 divide-y divide-white/5">
          {traces.map((t, idx) => (
            <div
              key={`${t.endpoint}-${idx}`}
              className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider",
                      t.provider === "coingecko"
                        ? "bg-mint/15 text-mint"
                        : t.provider === "solana-rpc"
                        ? "bg-electric/20 text-blue-300"
                        : "bg-purple-500/20 text-purple-300"
                    )}
                  >
                    {t.provider}
                  </span>
                  <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-fg-2">
                    {t.tier}
                  </span>
                  <code className="text-white/90 break-all font-mono text-[10.5px]">
                    {t.endpoint}
                  </code>
                </div>
                <div className="text-fg-3">{t.summary}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0 text-[10px] text-fg-2 num">
                <span className="rounded-full border border-white/10 px-2 py-0.5">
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
