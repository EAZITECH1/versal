"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "axon" | "white" | "terminal" | "tint";
  interactive?: boolean;
  as?: "div" | "section" | "article";
}

export const GlassCard = React.forwardRef<HTMLDivElement, GlassCardProps>(
  ({ className, variant = "axon", interactive = false, as: Comp = "div", children, ...props }, ref) => {
    return (
      <Comp
        ref={ref}
        className={cn(
          "p-4 sm:p-5 min-w-0 max-w-full",
          variant === "white"
            ? "axon-white-card"
            : variant === "terminal"
            ? "terminal-panel"
            : variant === "tint"
            ? "axon-card glass-tint"
            : "axon-card",
          interactive && "glass-interactive",
          className
        )}
        {...props}
      >
        {children}
      </Comp>
    );
  }
);
GlassCard.displayName = "GlassCard";
