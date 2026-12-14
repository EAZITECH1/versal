"use client";

import * as React from "react";
import { Bot, Plus, Copy, Check, KeyRound, ShieldAlert } from "lucide-react";
import { GlassCard } from "@/components/GlassCard";
import type { Agent, Reputation } from "@/lib/arbiter/types";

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
  const [origin, setOrigin] = React.useState("https://versal.vercel.app");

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
    <div className="space-y-5 max-w-5xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight flex items-center gap-2">
          <Bot className="size-6 text-electric" />
          <span>Agents &amp; MCP Hub</span>
        </h1>
        <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
          Register autonomous trading bots, issue API keys, track verified reputation scores, and connect Claude or Cursor via MCP.
        </p>
      </div>

      {/* Register Agent */}
      <GlassCard className="p-4 sm:p-5 space-y-3">
        <div className="text-xs font-semibold text-white">Register New Agent</div>
        <form onSubmit={handleCreate} className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[11px] text-fg-3 mb-1">Agent Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Raydium Sniper Bot"
              className="w-full h-9 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs text-white placeholder:text-fg-3 outline-none focus:border-electric"
            />
          </div>
          <div className="w-36">
            <label className="block text-[11px] text-fg-3 mb-1">Type</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as "bot" | "human")}
              className="w-full h-9 rounded-xl border border-white/10 bg-[#0D1224] px-3 text-xs text-white outline-none focus:border-electric"
            >
              <option value="bot">AI Bot (API Key)</option>
              <option value="human">Human Desk</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="btn-primary h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="size-3.5" />
            <span>{creating ? "Creating..." : "Create Agent"}</span>
          </button>
        </form>

        {newKey && (
          <div className="rounded-xl border border-mint/35 bg-mint/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <div className="font-semibold text-mint flex items-center gap-1.5">
                <KeyRound className="size-3.5" />
                <span>API Key Created (copy now — shown once):</span>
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
              className="glass-pill rounded-full px-3 py-1 text-[11px] text-white inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedKey ? <Check className="size-3 text-mint" /> : <Copy className="size-3" />}
              <span>{copiedKey ? "Copied" : "Copy"}</span>
            </button>
          </div>
        )}
      </GlassCard>

      {/* Agent Reputation Cards */}
      <div className="grid md:grid-cols-2 gap-4">
        {agents.map((a) => {
          const rep = a.reputation;
          return (
            <GlassCard key={a.id} className="p-4 sm:p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-white">{a.name}</h2>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase text-fg-2">
                      {a.kind}
                    </span>
                  </div>
                  <div className="text-[11px] text-fg-3 font-mono mt-0.5">
                    {a.id} {a.apiKeyPrefix ? `· ${a.apiKeyPrefix}` : ""}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xl font-semibold text-white num">{rep.score}</div>
                  <div className="text-[10px] text-fg-3">Reputation / 100</div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center rounded-xl border border-white/10 bg-white/[0.02] p-2.5 text-xs">
                <div>
                  <div className="font-semibold text-white num">{rep.checks}</div>
                  <div className="text-[10px] text-fg-3">Checks</div>
                </div>
                <div>
                  <div className="font-semibold text-mint num">{rep.approve}</div>
                  <div className="text-[10px] text-fg-3">Approve</div>
                </div>
                <div>
                  <div className="font-semibold text-coral num">{rep.veto}</div>
                  <div className="text-[10px] text-fg-3">VETO</div>
                </div>
                <div>
                  <div className="font-semibold text-amber-300 num flex items-center justify-center gap-1">
                    {rep.breaches > 0 && <ShieldAlert className="size-3 text-coral" />}
                    {rep.breaches}
                  </div>
                  <div className="text-[10px] text-fg-3">Breaches</div>
                </div>
              </div>

              <div className="text-[11px] text-fg-2 flex flex-wrap justify-between gap-2">
                <span>
                  Signals: <strong className="text-white num">{rep.signals}</strong> (
                  {rep.winRate !== null ? `${rep.winRate}% win` : "no settled yet"})
                </span>
                <span>
                  Mandate: min liq ${Math.round(a.mandate.minLiquidityUsd / 1000)}k · max slip{" "}
                  {a.mandate.maxSlippagePct}%
                </span>
              </div>
            </GlassCard>
          );
        })}
      </div>

      {/* MCP Integration Config */}
      <GlassCard className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Connect Any AI Agent via MCP (<code className="text-electric">/api/mcp</code>)
            </h2>
            <p className="text-xs text-fg-2 mt-0.5">
              Exposes <code>versal_check_trade</code>, <code>versal_token_due_diligence</code>,{" "}
              <code>versal_register_signal</code>, <code>versal_get_reputation</code>, and{" "}
              <code>versal_verify_receipt</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(mcpSnippet);
              setCopiedMcp(true);
              setTimeout(() => setCopiedMcp(false), 1500);
            }}
            className="glass-pill rounded-full px-3 py-1.5 text-xs text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedMcp ? <Check className="size-3.5 text-mint" /> : <Copy className="size-3.5" />}
            <span>{copiedMcp ? "Copied" : "Copy MCP JSON"}</span>
          </button>
        </div>

        <pre className="rounded-xl border border-white/10 bg-[#060913] p-3.5 text-[11px] text-white/90 overflow-x-auto font-mono">
          {mcpSnippet}
        </pre>

        <div className="text-[11px] text-fg-3">
          REST Endpoint: <code className="text-white/80">POST {origin}/api/v1/arbiter/check</code>{" "}
          with header <code className="text-white/80">x-api-key: vsl_live_...</code>
        </div>
      </GlassCard>
    </div>
  );
}
