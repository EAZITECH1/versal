"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface LiquidHighlightProps extends React.HTMLAttributes<HTMLDivElement> {
  active?: boolean;
  hoverable?: boolean;
  rounded?: "full" | "2xl" | "xl";
}

/**
 * Machined active state highlight used in navigation rails and list selectors.
 * Renders AXON's stark satin-white active surface when active.
 */
export const LiquidHighlight = React.forwardRef<HTMLDivElement, LiquidHighlightProps>(
  ({ className, active = false, hoverable = false, rounded = "xl", children, ...props }, ref) => {
    const radiusClass =
      rounded === "full" ? "rounded-full" : rounded === "xl" ? "rounded-xl" : "rounded-2xl";

    return (
      <div
        ref={ref}
        className={cn(
          "relative transition-all duration-200 min-w-0 max-w-full overflow-hidden",
          radiusClass,
          active && "axon-nav-active text-[#090A0D]",
          !active && hoverable && "hover:bg-white/[0.04]",
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);
LiquidHighlight.displayName = "LiquidHighlight";
