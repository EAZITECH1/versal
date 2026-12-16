"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { AIPanel } from "./AIPanel";
import { Dialog, SheetContent, DialogTitle } from "@/components/ui/dialog";

export const SearchContext = React.createContext<{
  query: string;
  setQuery: (q: string) => void;
}>({ query: "", setQuery: () => {} });

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [query, setQuery] = React.useState("");
  const [mobileAIOpen, setMobileAIOpen] = React.useState(false);

  const isStandalone =
    pathname === "/" ||
    pathname.startsWith("/how-it-works") ||
    pathname.startsWith("/verify") ||
    pathname.startsWith("/auth");

  if (isStandalone) {
    return (
      <div className="min-h-[100dvh] w-full bg-[#08090B] text-[#F4F5F7] selection:bg-electric selection:text-white overflow-x-hidden">
        {children}
      </div>
    );
  }

  return (
    <SearchContext.Provider value={{ query, setQuery }}>
      <div className="app-bg grain flex h-[100dvh] w-screen overflow-hidden text-fg">
        <Sidebar />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#08090B]">
          <Topbar
            searchQuery={query}
            onSearchChange={setQuery}
            onOpenMobileAI={() => setMobileAIOpen(true)}
          />
          <main className="scroll-panel flex-1 overflow-y-auto px-3.5 sm:px-6 pb-10 pt-3 min-w-0">
            {children}
          </main>
        </div>

        <div className="hidden xl:flex w-[348px] shrink-0 border-l border-white/[0.07] bg-[#0B0C10]">
          <AIPanel />
        </div>

        <Dialog open={mobileAIOpen} onOpenChange={setMobileAIOpen}>
          <SheetContent>
            <DialogTitle className="sr-only">Versal AI Partner</DialogTitle>
            <AIPanel onClose={() => setMobileAIOpen(false)} className="rounded-2xl border border-white/[0.08]" />
          </SheetContent>
        </Dialog>
      </div>
    </SearchContext.Provider>
  );
}
