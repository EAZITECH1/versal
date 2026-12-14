import * as React from "react";
import { CheckCircle2, AlertTriangle, XOctagon, MinusCircle } from "lucide-react";
import type { RuleStatus, Verdict } from "@/lib/arbiter/types";
import { cn } from "@/lib/utils";

export function VerdictBadge({
  verdict,
  size = "sm",
  className = "",
}: {
  verdict: Verdict;
  size?: "sm" | "lg";
  className?: string;
}) {
  const styles: Record<Verdict, string> = {
    APPROVE: "bg-emerald-500/12 text-emerald-300 border-emerald-400/35",
    CAUTION: "bg-amber-500/12 text-amber-300 border-amber-400/35",
    VETO: "bg-rose-500/12 text-rose-300 border-rose-400/35",
  };
  const Icon =
    verdict === "APPROVE"
      ? CheckCircle2
      : verdict === "CAUTION"
      ? AlertTriangle
      : XOctagon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border font-mono font-semibold tracking-wider uppercase",
        size === "lg" ? "px-3 py-1 text-[11px]" : "px-2 py-0.5 text-[10px]",
        styles[verdict],
        className
      )}
    >
      <Icon className={size === "lg" ? "size-3.5" : "size-2.5"} strokeWidth={2} />
      <span>{verdict}</span>
    </span>
  );
}

export function RuleStatusBadge({ status }: { status: RuleStatus }) {
  const map: Record<RuleStatus, { cls: string; label: string; Icon: typeof CheckCircle2 }> = {
    pass: { cls: "bg-emerald-500/10 text-emerald-300 border-emerald-400/30", label: "PASS", Icon: CheckCircle2 },
    warn: { cls: "bg-amber-500/10 text-amber-300 border-amber-400/30", label: "WARN", Icon: AlertTriangle },
    fail: { cls: "bg-rose-500/12 text-rose-300 border-rose-400/35", label: "FAIL", Icon: XOctagon },
    skip: { cls: "bg-white/[0.04] text-fg-3 border-white/10", label: "SKIP", Icon: MinusCircle },
  };
  const cfg = map[status];
  const Icon = cfg.Icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider",
        cfg.cls
      )}
    >
      <Icon className="size-2.5" strokeWidth={2} />
      <span>{cfg.label}</span>
    </span>
  );
}
