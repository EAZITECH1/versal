"use client";

import * as React from "react";
import { Database, Search, Plus } from "lucide-react";
import { GlassCard } from "@/components/GlassCard";
import { cn } from "@/lib/utils";
import type { MemoryCitation } from "@/lib/arbiter/types";

interface VaultMemory extends MemoryCitation {
  kind?: string;
  symbol?: string | null;
  mint?: string | null;
  createdAt?: string | null;
}

export default function MemoryPage() {
  const [agentMemories, setAgentMemories] = React.useState<VaultMemory[]>([]);
  const [globalMemories, setGlobalMemories] = React.useState<VaultMemory[]>([]);
  const [mem0Configured, setMem0Configured] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searchResults, setSearchResults] = React.useState<VaultMemory[] | null>(null);

  const [symbol, setSymbol] = React.useState("BONK");
  const [severity, setSeverity] = React.useState<"info" | "loss" | "rug" | "positive">("loss");
  const [text, setText] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const loadMemories = React.useCallback(async () => {
    const res = await fetch("/api/v1/memory", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setMem0Configured(Boolean(data.mem0Configured));
      setAgentMemories(data.agentMemories || []);
      setGlobalMemories(data.globalMemories || []);
    }
  }, []);

  React.useEffect(() => {
    loadMemories();
  }, [loadMemories]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    const res = await fetch(
      `/api/v1/memory?query=${encodeURIComponent(searchQuery.trim())}`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const data = await res.json();
      setSearchResults(data.results || []);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || saving) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: severity === "rug" ? "global" : "agent",
          kind: severity === "rug" ? "rug" : "note",
          severity,
          symbol: symbol.trim().toUpperCase(),
          text: text.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setText("");
        setNotice(`Stored in ${data.backend === "mem0" ? "Mem0 Cloud" : "Local Memory Mirror"} (${data.id}).`);
        await loadMemories();
      } else {
        setNotice(data.error || "Failed to save memory");
      }
    } finally {
      setSaving(false);
    }
  };

  const displayList = searchResults ?? [...agentMemories, ...globalMemories];

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight flex items-center gap-2">
            <Database className="size-6 text-purple-400" />
            <span>Mem0 Risk Memory Vault</span>
          </h1>
          <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
            Live records from Mem0 Cloud linked by SHA-256 receipt hash. Prior rugs, breaches, or losses automatically downgrade future verdicts via Rule R10.
          </p>
        </div>

        <span
          className={cn(
            "rounded-full border px-3 py-1 text-[11px] font-medium",
            mem0Configured
              ? "border-mint/35 bg-mint/10 text-mint"
              : "border-amber-400/35 bg-amber-400/10 text-amber-200"
          )}
        >
          {mem0Configured ? "Mem0 Cloud Connected" : "MEM0_API_KEY Not Set"}
        </span>
      </div>

      {notice && (
        <div className="rounded-2xl border border-purple-400/35 bg-purple-500/10 px-4 py-3 text-xs text-purple-200">
          {notice}
        </div>
      )}

      {/* Search & Add */}
      <div className="grid md:grid-cols-2 gap-4">
        <GlassCard className="p-4 sm:p-5 space-y-3">
          <div className="text-xs font-semibold text-white">Semantic Search (Mem0 Cloud)</div>
          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search past verdicts, rugs, breaches..."
              className="flex-1 h-9 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs text-white placeholder:text-fg-3 outline-none focus:border-electric"
            />
            <button
              type="submit"
              className="btn-primary h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Search className="size-3.5" />
              <span>Recall</span>
            </button>
            {searchResults && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSearchResults(null);
                }}
                className="glass-pill h-9 px-3 rounded-xl text-xs text-fg-2 hover:text-white cursor-pointer"
              >
                Clear
              </button>
            )}
          </form>
        </GlassCard>

        <GlassCard className="p-4 sm:p-5 space-y-3">
          <div className="text-xs font-semibold text-white">Record Risk Lesson</div>
          <form onSubmit={handleAdd} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                placeholder="Symbol (e.g. BONK)"
                className="h-9 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs text-white outline-none focus:border-electric"
              />
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as typeof severity)}
                className="h-9 rounded-xl border border-white/10 bg-[#0D1224] px-3 text-xs text-white outline-none focus:border-electric"
              >
                <option value="loss">Loss Lesson (triggers R10)</option>
                <option value="rug">Global Rug Flag (triggers R10)</option>
                <option value="positive">Positive Setup</option>
                <option value="info">Neutral Note</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Observation or trade lesson..."
                className="flex-1 h-9 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs text-white placeholder:text-fg-3 outline-none focus:border-electric"
              />
              <button
                type="submit"
                disabled={saving}
                className="btn-primary h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="size-3.5" />
                <span>Save</span>
              </button>
            </div>
          </form>
        </GlassCard>
      </div>

      {/* Stored Memories */}
      <GlassCard className="p-4 sm:p-5 space-y-3">
        <div className="text-sm font-semibold text-white">
          {searchResults ? `Semantic Matches (${searchResults.length})` : `Live Mem0 Records (${displayList.length})`}
        </div>
        {displayList.length === 0 ? (
          <p className="text-xs text-fg-3 py-6 text-center">
            No memories in Mem0 yet. Run a check in the Arbiter Console or Agent Playground to write your first verifiable decision record.
          </p>
        ) : (
          <div className="space-y-2.5">
            {displayList.map((m) => (
              <div
                key={`${m.scope}-${m.id}`}
                className="rounded-2xl border border-white/10 bg-white/[0.02] p-3.5 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-purple-500/20 text-purple-300 px-2 py-0.5 text-[10px] font-semibold uppercase">
                      {m.scope}
                    </span>
                    {m.symbol && (
                      <span className="rounded bg-white/10 text-white px-2 py-0.5 text-[10px] font-semibold">
                        {m.symbol}
                      </span>
                    )}
                    {m.severity && (
                      <span className="rounded bg-white/[0.06] text-fg-2 px-2 py-0.5 text-[10px] uppercase">
                        {m.severity}
                      </span>
                    )}
                    <span className="text-[10px] text-fg-3">{m.backend}</span>
                  </div>
                  {m.receiptHash && (
                    <span className="font-mono text-[10px] text-fg-3">
                      receipt #{m.receiptHash.slice(0, 12)}
                    </span>
                  )}
                </div>
                <p className="text-white/90 leading-relaxed">{m.text}</p>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
