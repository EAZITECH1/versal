"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import {
  Search,
  Bot,
  ChevronDown,
  ChevronRight,
  Database,
  HelpCircle,
  LogOut,
  ShieldCheck,
  FileCheck2,
} from "lucide-react";
import { GuidedTourModal } from "@/components/layout/GuidedTourModal";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const ROUTE_TITLES: Record<string, string> = {
  "/dashboard": "Arbiter Console",
  "/signals": "Agent Calls",
  "/radar": "Token Radar",
  "/agents": "Agents & MCP",
  "/receipts": "Receipts & Replay",
  "/memory": "Memory Vault",
  "/playground": "Agent Playground",
};

export interface TopbarProps {
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  onOpenMobileAI?: () => void;
}

export function Topbar({
  searchQuery = "",
  onSearchChange,
  onOpenMobileAI,
}: TopbarProps) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const user = session?.user;
  const [guideOpen, setGuideOpen] = React.useState(false);

  const pageTitle = React.useMemo(() => {
    const match = Object.entries(ROUTE_TITLES).find(([prefix]) =>
      pathname.startsWith(prefix)
    );
    return match ? match[1] : "Workspace";
  }, [pathname]);

  const initials = React.useMemo(() => {
    if (user?.name) {
      const parts = user.name.trim().split(/\s+/);
      if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      }
      return parts[0].slice(0, 2).toUpperCase();
    }
    if (user?.email) {
      return user.email.slice(0, 2).toUpperCase();
    }
    return "VS";
  }, [user]);

  return (
    <header className="flex items-center justify-between gap-3 px-3.5 sm:px-6 h-14 border-b border-white/[0.07] bg-[#08090B] shrink-0 min-w-0">
      {/* Left AXON Breadcrumb */}
      <div className="flex items-center gap-1.5 text-xs min-w-0 flex-1 sm:flex-initial">
        <span className="hidden sm:inline font-mono text-fg-3">Versal</span>
        <ChevronRight className="hidden sm:inline size-3.5 text-fg-3 shrink-0" strokeWidth={1.75} />
        <span className="font-medium text-white truncate">{pageTitle}</span>
      </div>

      {/* Right Search + Controls */}
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0">
        <div className="relative hidden sm:block sm:w-52 md:w-64 min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-fg-3" strokeWidth={1.75} />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange?.(e.target.value)}
            placeholder="Filter tokens, receipts..."
            aria-label="Filter tokens, receipts, or memories"
            className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#111318] pl-8 pr-3 text-xs text-white placeholder:text-fg-3 outline-none transition-colors focus:border-electric-hi"
          />
        </div>

        <span className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#111318] px-2.5 h-9 font-mono text-[10.5px] text-fg-2 shrink-0">
          <span className="size-1.5 rounded-full bg-mint" />
          Data by Coingecko API
        </span>

        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          aria-label="Open 60-second guide"
          className="glass-pill inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-fg-2 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0 cursor-pointer"
        >
          <HelpCircle className="size-3.5 text-mint" strokeWidth={1.75} />
          <span className="hidden sm:inline">Guide</span>
        </button>

        <ThemeToggle />

        <button
          type="button"
          onClick={onOpenMobileAI}
          aria-label="Open Versal AI Partner"
          className="xl:hidden glass-pill inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 sm:px-3 text-xs font-medium text-white hover:bg-white/[0.06] shrink-0 cursor-pointer"
        >
          <span className="size-2 rounded-full bg-mint" />
          <span className="hidden md:inline font-mono text-[11px]">VERSAL AI</span>
        </button>

        <Link
          href="/agents"
          aria-label="Agents & MCP"
          className="glass-pill relative inline-flex size-9 items-center justify-center rounded-lg text-fg-2 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
        >
          <Bot className="size-4" strokeWidth={1.75} />
        </Link>

        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="User account menu"
                className="glass-pill flex items-center gap-2 rounded-lg h-9 py-1 pl-1 pr-2 text-left hover:bg-white/[0.06] transition-colors shrink-0 cursor-pointer"
              >
                <div className="relative size-7 rounded-md overflow-hidden border border-white/15 bg-[#151820] shrink-0">
                  {user.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.image}
                      alt={user.name || user.email || "Google account"}
                      className="size-full object-cover"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center font-mono text-[11px] font-semibold text-white">
                      {initials}
                    </div>
                  )}
                </div>
                <div className="hidden lg:block leading-tight min-w-0 max-w-[124px]">
                  {user.name && (
                    <div className="text-[11.5px] font-medium text-white truncate">
                      {user.name}
                    </div>
                  )}
                  {user.email && (
                    <div className="text-[10px] font-mono text-fg-3 truncate">
                      {user.email}
                    </div>
                  )}
                </div>
                <ChevronDown className="size-3.5 text-fg-3 shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 p-1.5">
              <div className="px-2.5 py-2 border-b border-white/[0.08] mb-1">
                {user.name && (
                  <div className="text-xs font-semibold text-white truncate">
                    {user.name}
                  </div>
                )}
                {user.email && (
                  <div className="text-[11px] font-mono text-fg-3 truncate">
                    {user.email}
                  </div>
                )}
              </div>

              <DropdownMenuItem asChild>
                <Link href="/dashboard" className="flex items-center gap-2 cursor-pointer">
                  <ShieldCheck className="size-3.5 text-fg-2" />
                  <span>Arbiter Console</span>
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem asChild>
                <Link href="/receipts" className="flex items-center gap-2 cursor-pointer">
                  <FileCheck2 className="size-3.5 text-fg-2" />
                  <span>Receipts &amp; Replay</span>
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem asChild>
                <Link href="/memory" className="flex items-center gap-2 cursor-pointer">
                  <Database className="size-3.5 text-fg-2" />
                  <span>Mem0 Memory Vault</span>
                </Link>
              </DropdownMenuItem>

              <div className="my-1 border-t border-white/[0.08]" />

              <DropdownMenuItem
                onClick={() => signOut({ callbackUrl: "/" })}
                className="flex items-center gap-2 text-coral focus:text-coral cursor-pointer"
              >
                <LogOut className="size-3.5" />
                <span>Sign Out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <GuidedTourModal open={guideOpen} onOpenChange={setGuideOpen} />
    </header>
  );
}
