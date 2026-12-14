"use client";

import * as React from "react";
import { Bot, Plus, Copy, Check, KeyRound, ShieldAlert } from "lucide-react";
import type { Agent, Reputation } from "@/lib/arbiter/types";
import { cn } from "@/lib/utils";

interface AgentWithRep extends Agent {
  reputation: Reputation;
}

export default function AgentsPage() {
  const [agents, setAgents] = React.useState<AgentWithRep[]>([]);
  const [name, setName] = React.useState("");
  const [kind, setKind] = React.useState<"bot" | "human">("bot");
  const [creating, setCreating] = React.useState(false);
  const [newKey, setNewKey] = React.useState<string | null>(null);
  const [copiedKey, setCopiedKey] = React.useState(false);
  const [copiedMcp, setCopiedMcp] = React.useState(false);
  const [origin, setOrigin] = React.useState("https://versal-ai.vercel.app");

  React.useEffect(() => {
    if (typeof window !== "undefined") setOrigin(window.location.origin);
  }, []);

  const loadAgents = React.useCallback(async () => {
    const res = await fetch("/api/v1/agents", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setAgents(data.agents || []);
    }
  }, []);

  React.useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || creating) return;
    setCreating(true);
    setNewKey(null);
    try {
      const res = await fetch("/api/v1/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), kind }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.apiKey) setNewKey(data.apiKey);
        setName("");
        await loadAgents();
      }
    } finally {
      setCreating(false);
    }
  };

  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        "versal-arbiter": {
          command: "npx",
          args: ["-y", "mcp-remote", `${origin}/api/mcp`],
        },
      },
    },
    null,
    2
  );

  return (
    <div className="space-y-5 max-w-[1200px]">
      <div>
        <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-fg-3">
          [ AGENT REGISTRY &amp; MCP ]
        </div>
        <h1 className="text-2xl font-medium text-white tracking-tight mt-0.5 flex items-center gap-2">
          <Bot className="size-5 text-mint" strokeWidth={1.75} />
          <span>Agents &amp; MCP Hub</span>
        </h1>
        <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
          Register autonomous trading bots, issue API keys, track verified reputation scores, and connect Claude or Cursor via MCP.
        </p>
      </div>

      {/* Register Agent Panel */}
      <div className="terminal-panel p-4 sm:p-5 space-y-3">
        <div className="font-mono text-[11px] uppercase tracking-wider font-semibold text-white">
          Register New Agent
        </div>
        <form onSubmit={handleCreate} className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[210px] space-y-1.5">
            <label className="block font-mono text-[10.5px] uppercase tracking-wider text-fg-3">
              Agent Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Raydium Sniper Bot"
              className="terminal-input w-full h-9 rounded-lg px-3 text-xs outline-none"
            />
          </div>
          <div className="w-40 space-y-1.5">
            <label className="block font-mono text-[10.5px] uppercase tracking-wider text-fg-3">
              Type
            </label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as "bot" | "human")}
              className="terminal-input w-full h-9 rounded-lg px-3 text-xs font-mono outline-none"
            >
              <option value="bot">AI Bot (API Key)</option>
              <option value="human">Human Desk</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="btn-machined h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Plus className="size-3.5" />
            <span>{creating ? "Creating..." : "Create Agent"}</span>
          </button>
        </form>

        {newKey && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <div className="font-semibold text-emerald-300 flex items-center gap-1.5 font-mono text-[11px]">
                <KeyRound className="size-3.5" />
                <span>API KEY CREATED (COPY NOW — SHOWN ONCE):</span>
              </div>
              <code className="font-mono text-[11px] text-white break-all">{newKey}</code>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(newKey);
                setCopiedKey(true);
                setTimeout(() => setCopiedKey(false), 1500);
              }}
              className="glass-pill rounded-lg px-3 py-1.5 font-mono text-[11px] text-white inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedKey ? <Check className="size-3 text-mint" /> : <Copy className="size-3" />}
              <span>{copiedKey ? "Copied" : "Copy"}</span>
            </button>
          </div>
        )}
      </div>

      {/* AXON Active AI Agents Cards */}
      <div className="grid md:grid-cols-2 gap-4">
        {agents.map((a) => {
          const rep = a.reputation;
          const pct = Math.max(0, Math.min(100, rep.score));
          return (
            <div key={a.id} className="axon-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm font-semibold text-white truncate">{a.name}</h2>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase",
                        rep.breaches > 0
                          ? "border-amber-400/35 bg-amber-500/10 text-amber-300"
                          : "border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
                      )}
                    >
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          rep.breaches > 0 ? "bg-amber-400" : "bg-emerald-400"
                        )}
                      />
                      {rep.breaches > 0 ? "CAUTION" : "ACTIVE"}
                    </span>
                    <span className="rounded border border-white/10 bg-[#08090B] px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-fg-3">
                      {a.kind}
                    </span>
                  </div>
                  <div className="text-[11px] text-fg-3 font-mono truncate">
                    {a.id} {a.apiKeyPrefix ? `· ${a.apiKeyPrefix}` : ""}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono text-2xl font-medium text-white num">{rep.score}</div>
                  <div className="font-mono text-[9.5px] uppercase tracking-wider text-fg-3">
                    REP / 100
                  </div>
                </div>
              </div>

              {/* 4-Col Hairline Metrics */}
              <div className="grid grid-cols-4 divide-x divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#08090B] py-2.5 text-center">
                <div>
                  <div className="font-mono text-sm font-semibold text-white num">{rep.checks}</div>
                  <div className="font-mono text-[9.5px] uppercase text-fg-3">Checks</div>
                </div>
                <div>
                  <div className="font-mono text-sm font-semibold text-emerald-300 num">
                    {rep.approve}
                  </div>
                  <div className="font-mono text-[9.5px] uppercase text-fg-3">Approve</div>
                </div>
                <div>
                  <div className="font-mono text-sm font-semibold text-rose-300 num">{rep.veto}</div>
                  <div className="font-mono text-[9.5px] uppercase text-fg-3">VETO</div>
                </div>
                <div>
                  <div className="font-mono text-sm font-semibold text-amber-300 num flex items-center justify-center gap-1">
                    {rep.breaches > 0 && <ShieldAlert className="size-3 text-rose-400" />}
                    {rep.breaches}
                  </div>
                  <div className="font-mono text-[9.5px] uppercase text-fg-3">Breaches</div>
                </div>
              </div>

              {/* AXON Hatched Bar Meter */}
              <div className="space-y-1.5">
                <div className="h-2.5 w-full rounded bg-[#08090B] border border-white/[0.08] overflow-hidden p-[1px]">
                  <div
                    className="hatched-bar h-full rounded-[3px] transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="font-mono text-[10.5px] text-fg-3 flex flex-wrap justify-between gap-2">
                  <span>
                    Signals: <strong className="text-white num">{rep.signals}</strong> (
                    {rep.winRate !== null ? `${rep.winRate}% win` : "unsettled"})
                  </span>
                  <span>
                    Min liq ${Math.round(a.mandate.minLiquidityUsd / 1000)}k · Max slip{" "}
                    {a.mandate.maxSlippagePct}%
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* MCP Integration Config */}
      <div className="terminal-panel p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Connect Any AI Agent via MCP (
              <code className="font-mono text-mint">/api/mcp</code>)
            </h2>
            <p className="text-xs text-fg-2 mt-0.5">
              Exposes <code className="font-mono text-white">versal_check_trade</code>,{" "}
              <code className="font-mono text-white">versal_token_due_diligence</code>,{" "}
              <code className="font-mono text-white">versal_register_signal</code>,{" "}
              <code className="font-mono text-white">versal_get_reputation</code>, and{" "}
              <code className="font-mono text-white">versal_verify_receipt</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(mcpSnippet);
              setCopiedMcp(true);
              setTimeout(() => setCopiedMcp(false), 1500);
            }}
            className="glass-pill rounded-lg px-3 py-1.5 font-mono text-[11px] text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedMcp ? <Check className="size-3.5 text-mint" /> : <Copy className="size-3.5" />}
            <span>{copiedMcp ? "Copied" : "Copy MCP JSON"}</span>
          </button>
        </div>

        <pre className="rounded-xl border border-white/[0.08] bg-[#08090B] p-3.5 text-[11px] text-white/90 overflow-x-auto font-mono">
          {mcpSnippet}
        </pre>

        <div className="font-mono text-[11px] text-fg-3">
          REST Endpoint: <code className="text-white/85">POST {origin}/api/v1/arbiter/check</code>{" "}
          with header <code className="text-white/85">x-api-key: vsl_live_...</code>
        </div>
      </div>
    </div>
  );
}
