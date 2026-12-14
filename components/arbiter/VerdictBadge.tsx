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
    APPROVE: "bg-mint/15 text-mint border-mint/40",
    CAUTION: "bg-amber-400/15 text-amber-300 border-amber-400/40",
    VETO: "bg-coral/15 text-coral border-coral/40",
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
        "inline-flex items-center gap-1.5 rounded-full border font-semibold tracking-wide",
        size === "lg" ? "px-3.5 py-1.5 text-xs" : "px-2.5 py-0.5 text-[11px]",
        styles[verdict],
        className
      )}
    >
      <Icon className={size === "lg" ? "size-3.5" : "size-3"} />
      <span>{verdict}</span>
    </span>
  );
}

export function RuleStatusBadge({ status }: { status: RuleStatus }) {
  const map: Record<RuleStatus, { cls: string; label: string; Icon: typeof CheckCircle2 }> = {
    pass: { cls: "bg-mint/12 text-mint border-mint/30", label: "PASS", Icon: CheckCircle2 },
    warn: { cls: "bg-amber-400/12 text-amber-300 border-amber-400/30", label: "WARN", Icon: AlertTriangle },
    fail: { cls: "bg-coral/15 text-coral border-coral/35", label: "FAIL", Icon: XOctagon },
    skip: { cls: "bg-white/[0.05] text-fg-3 border-white/10", label: "SKIP", Icon: MinusCircle },
  };
  const cfg = map[status];
  const Icon = cfg.Icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
        cfg.cls
      )}
    >
      <Icon className="size-2.5" />
      <span>{cfg.label}</span>
    </span>
  );
}
