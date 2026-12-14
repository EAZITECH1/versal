"use client";

import * as React from "react";
import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import {
  Search,
  Bot,
  ChevronDown,
  Database,
  LogOut,
  ShieldCheck,
  FileCheck2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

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
  const { data: session } = useSession();
  const user = session?.user;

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
    <header className="flex items-center justify-between gap-2 sm:gap-4 px-3.5 sm:px-6 pt-4 sm:pt-5 pb-3 shrink-0 min-w-0">
      <div className="relative flex-1 min-w-0 max-w-[160px] sm:max-w-[260px] md:max-w-[300px]">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange?.(e.target.value)}
          placeholder="Filter tokens, receipts, memories..."
          aria-label="Filter tokens, receipts, or memories"
          className="glass-pill h-9 sm:h-10 w-full rounded-full pl-3.5 pr-8 sm:pl-4 sm:pr-10 text-xs sm:text-sm text-white placeholder:text-fg-3 outline-none transition-colors focus:border-electric/60"
        />
        <Search className="pointer-events-none absolute right-3 top-1/2 size-3.5 sm:size-4 -translate-y-1/2 text-fg-2" />
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] text-fg-2">
          <span className="size-1.5 rounded-full bg-mint" />
          Data by Coingecko API
        </span>

        <button
          type="button"
          onClick={onOpenMobileAI}
          aria-label="Open Versal AI Partner"
          className="xl:hidden glass-pill inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-full px-2.5 sm:px-3.5 text-xs font-medium text-white hover:bg-white/[0.08]"
        >
          <span className="ring-conic inline-flex size-4 items-center justify-center rounded-full p-[1px]">
            <span className="size-full rounded-full bg-[#070814]" />
          </span>
          <span className="hidden md:inline">AI Partner</span>
        </button>

        <Link
          href="/agents"
          aria-label="Agents & MCP"
          className="glass-pill relative inline-flex size-9 sm:size-10 items-center justify-center rounded-full text-fg-2 hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
        >
          <Bot className="size-3.5 sm:size-4" />
        </Link>

        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="User account menu"
                className="glass-pill flex items-center gap-2 rounded-full py-1 pl-1 sm:pl-1.5 pr-2 sm:pr-3 text-left hover:bg-white/[0.08] transition-colors shrink-0"
              >
                <div className="relative size-7 sm:size-8 rounded-full overflow-hidden bg-gradient-to-tr from-[#2F6BFF] to-[#6D5EF5] p-[1.5px] shrink-0">
                  {user.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.image}
                      alt={user.name || user.email || "Google account"}
                      className="size-full rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center rounded-full bg-ink text-[11px] sm:text-xs font-semibold text-white">
                      {initials}
                    </div>
                  )}
                </div>
                <div className="hidden lg:block leading-tight min-w-0 max-w-[140px]">
                  {user.name && (
                    <div className="text-xs font-medium text-white truncate">
                      {user.name}
                    </div>
                  )}
                  {user.email && (
                    <div className="text-[10px] text-fg-3 truncate">
                      {user.email}
                    </div>
                  )}
                </div>
                <ChevronDown className="size-3 sm:size-3.5 text-fg-2 shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 p-1.5">
              <div className="px-2.5 py-2 border-b border-white/10 mb-1">
                {user.name && (
                  <div className="text-xs font-semibold text-white truncate">
                    {user.name}
                  </div>
                )}
                {user.email && (
                  <div className="text-[11px] text-fg-3 truncate">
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
                  <span>Receipts & Replay</span>
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem asChild>
                <Link href="/memory" className="flex items-center gap-2 cursor-pointer">
                  <Database className="size-3.5 text-fg-2" />
                  <span>Mem0 Memory Vault</span>
                </Link>
              </DropdownMenuItem>

              <div className="my-1 border-t border-white/10" />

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
    </header>
  );
}
