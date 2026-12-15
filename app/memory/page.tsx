"use client";

import * as React from "react";
import { Database, Search, Plus } from "lucide-react";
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
    <div className="space-y-5 max-w-[1200px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-fg-3">
            [ PERSISTENT RISK MEMORY ]
          </div>
          <h1 className="text-2xl font-medium text-white tracking-tight mt-0.5 flex items-center gap-2">
            <Database className="size-5 text-sky-400" strokeWidth={1.75} />
            <span>Mem0 Risk Memory Vault</span>
          </h1>
          <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
            Live records from Mem0 Cloud linked by SHA-256 receipt hash. Prior rugs, breaches, or losses automatically downgrade future verdicts via Rule R10.
          </p>
        </div>

        <span
          className={cn(
            "rounded-lg border px-3 py-1.5 font-mono text-[11px] font-medium",
            mem0Configured
              ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
              : "border-amber-400/35 bg-amber-500/10 text-amber-200"
          )}
        >
          {mem0Configured ? "MEM0 CLOUD CONNECTED" : "MEM0_API_KEY NOT SET"}
        </span>
      </div>

      {notice && (
        <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 px-4 py-3 font-mono text-xs text-sky-200 break-words [overflow-wrap:anywhere]">
          {notice}
        </div>
      )}

      <div className="terminal-panel px-4 py-3 text-xs text-fg-2 bg-[#0D1015]">
        <strong className="font-mono text-[11px] uppercase tracking-wider text-mint mr-2">
          How It Works:
        </strong>
        Every loss or rug record saved here is automatically recalled by <strong className="text-white">Rule R10</strong> to warn or block future trades on that token.
      </div>

      {/* Search & Add */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="terminal-panel p-4 sm:p-5 space-y-3 min-w-0">
          <div className="font-mono text-[11px] uppercase tracking-wider font-semibold text-white">
            Semantic Search (Mem0 Cloud)
          </div>
          <form onSubmit={handleSearch} className="flex flex-wrap sm:flex-nowrap gap-2 min-w-0">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search past verdicts, rugs, breaches..."
              className="terminal-input flex-1 min-w-0 h-9 rounded-lg px-3 text-xs placeholder:text-fg-3 outline-none"
            />
            <button
              type="submit"
              className="btn-machined h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
                className="glass-pill h-9 px-3 rounded-lg font-mono text-xs text-fg-2 hover:text-white cursor-pointer"
              >
                Clear
              </button>
            )}
          </form>
        </div>

        <div className="terminal-panel p-4 sm:p-5 space-y-3 min-w-0">
          <div className="font-mono text-[11px] uppercase tracking-wider font-semibold text-white">
            Record Risk Lesson
          </div>
          <form onSubmit={handleAdd} className="space-y-2.5 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                placeholder="Symbol (e.g. BONK)"
                className="terminal-input h-9 rounded-lg px-3 text-xs font-mono outline-none min-w-0"
              />
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as typeof severity)}
                className="terminal-input h-9 rounded-lg px-3 text-xs font-mono outline-none min-w-0"
              >
                <option value="loss">Loss Lesson (triggers R10)</option>
                <option value="rug">Global Rug Flag (triggers R10)</option>
                <option value="positive">Positive Setup</option>
                <option value="info">Neutral Note</option>
              </select>
            </div>
            <div className="flex gap-2 min-w-0">
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Observation or trade lesson..."
                className="terminal-input flex-1 min-w-0 h-9 rounded-lg px-3 text-xs placeholder:text-fg-3 outline-none"
              />
              <button
                type="submit"
                disabled={saving}
                className="btn-machined h-9 px-4 shrink-0 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Plus className="size-3.5" />
                <span>Save</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Stored Memories */}
      <div className="terminal-panel overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.08] font-mono text-xs uppercase tracking-wider font-semibold text-white bg-white/[0.015]">
          {searchResults
            ? `Semantic Matches (${searchResults.length})`
            : `Live Mem0 Records (${displayList.length})`}
        </div>
        <div className="p-4 sm:p-5">
          {displayList.length === 0 ? (
            <p className="font-mono text-xs text-fg-3 py-8 text-center">
              No memories in Mem0 yet. Run a check in the Arbiter Console or Agent Playground to write your first verifiable decision record.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#08090B]">
              {displayList.map((m) => (
                <div
                  key={`${m.scope}-${m.id}`}
                  className="p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 font-mono">
                      <span className="rounded border border-sky-400/30 bg-sky-500/12 text-sky-300 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase">
                        {m.scope}
                      </span>
                      {m.symbol && (
                        <span className="rounded border border-white/15 bg-white/[0.06] text-white px-1.5 py-0.5 text-[9.5px] font-semibold">
                          {m.symbol}
                        </span>
                      )}
                      {m.severity && (
                        <span className="rounded border border-white/10 bg-white/[0.03] text-fg-2 px-1.5 py-0.5 text-[9.5px] uppercase">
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
                  <p className="text-white/90 leading-relaxed break-words [overflow-wrap:anywhere]">{m.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
