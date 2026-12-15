"use client";

import * as React from "react";
import {
  Bot,
  Plus,
  Copy,
  Check,
  KeyRound,
  ShieldAlert,
  Terminal,
  Play,
  RefreshCw,
} from "lucide-react";
import type { Agent, AgentKind, Reputation } from "@/lib/arbiter/types";
import { cn } from "@/lib/utils";

interface AgentWithRep extends Agent {
  reputation: Reputation;
}

const KIND_LABELS: Record<string, string> = {
  autonomous: "Autonomous Trading Bot",
  mcp: "MCP Agent (Claude / Cursor)",
  "copy-guard": "Execution Guardrail Proxy",
  bot: "Autonomous Trading Bot",
};

export default function AgentsPage() {
  const [agents, setAgents] = React.useState<AgentWithRep[]>([]);
  const [name, setName] = React.useState("");
  const [kind, setKind] = React.useState<AgentKind>("autonomous");
  const [creating, setCreating] = React.useState(false);
  const [newKey, setNewKey] = React.useState<string | null>(null);
  const [copiedKey, setCopiedKey] = React.useState(false);
  const [copiedSnippet, setCopiedSnippet] = React.useState(false);
  const [snippetTab, setSnippetTab] = React.useState<"mcp" | "ts" | "curl">("mcp");
  const [origin, setOrigin] = React.useState("https://versal-ai.vercel.app");

  // Interactive MCP JSON-RPC Console
  const [mcpRunning, setMcpRunning] = React.useState<"list" | "trade" | null>(null);
  const [mcpOutput, setMcpOutput] = React.useState<string | null>(null);
  const [mcpError, setMcpError] = React.useState<string | null>(null);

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

  const runMcpTest = async (mode: "list" | "trade") => {
    setMcpRunning(mode);
    setMcpError(null);
    try {
      const payload =
        mode === "list"
          ? { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }
          : {
              jsonrpc: "2.0",
              id: 2,
              method: "tools/call",
              params: {
                name: "versal_check_trade",
                arguments: {
                  token: "JUP",
                  side: "buy",
                  sizeUsd: 1000,
                  agentId: agents[0]?.id || "mcp-live-tester",
                  rationale: "Live MCP pre-trade policy check from Agents Hub",
                },
              },
            };

      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setMcpError(data?.error?.message || "MCP call failed");
      } else {
        setMcpOutput(JSON.stringify(data, null, 2));
      }
    } catch (err) {
      setMcpError(err instanceof Error ? err.message : "Network error");
    } finally {
      setMcpRunning(null);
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

  const tsSnippet = `const res = await fetch("${origin}/api/v1/arbiter/check", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-api-key": process.env.VERSAL_API_KEY!,
  },
  body: JSON.stringify({
    token: "JUP",
    side: "buy",
    sizeUsd: 1000,
    rationale: "4H breakout on rising DEX volume",
  }),
});
const { receipt } = await res.json();
if (receipt.verdict === "VETO") throw new Error(receipt.reasons.join("; "));`;

  const curlSnippet = `curl -sS -X POST "${origin}/api/v1/arbiter/check" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: vsl_live_your_key" \\
  -d '{"token":"JUP","side":"buy","sizeUsd":1000,"rationale":"Pre-swap guard"}'`;

  const activeSnippet =
    snippetTab === "mcp" ? mcpSnippet : snippetTab === "ts" ? tsSnippet : curlSnippet;

  return (
    <div className="space-y-5 max-w-[1200px]">
      <div>
        <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-fg-3">
          [ AUTONOMOUS AGENT REGISTRY &amp; MCP ]
        </div>
        <h1 className="text-2xl font-medium text-white tracking-tight mt-0.5 flex items-center gap-2">
          <Bot className="size-5 text-mint" strokeWidth={1.75} />
          <span>Agents &amp; MCP Hub</span>
        </h1>
        <p className="text-xs sm:text-sm text-fg-2 mt-0.5">
          Register autonomous Solana trading bots, issue per-agent API keys, inspect reputation scores, and test the 6-tool MCP JSON-RPC server live.
        </p>
      </div>

      {/* 3-Step Connect Guide */}
      <div className="terminal-panel px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono bg-[#0D1015]">
        <div className="flex items-center gap-2 text-fg-2">
          <span className="text-mint font-semibold shrink-0">01.</span>
          <span>Create an agent API key below</span>
        </div>
        <div className="flex items-center gap-2 text-fg-2">
          <span className="text-white font-semibold shrink-0">02.</span>
          <span>Test live MCP tools in 1 click</span>
        </div>
        <div className="flex items-center gap-2 text-fg-2">
          <span className="text-emerald-300 font-semibold shrink-0">03.</span>
          <span>Paste URL/config into Claude, ChatGPT, or your bot</span>
        </div>
      </div>

      {/* Register AI Agent Panel */}
      <div className="terminal-panel p-4 sm:p-5 space-y-3">
        <div className="font-mono text-[11px] uppercase tracking-wider font-semibold text-white">
          Register New AI Agent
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
              placeholder="e.g. Raydium Sniper Agent"
              className="terminal-input w-full h-9 rounded-lg px-3 text-xs outline-none"
            />
          </div>
          <div className="w-full sm:w-56 space-y-1.5">
            <label className="block font-mono text-[10.5px] uppercase tracking-wider text-fg-3">
              Agent Archetype
            </label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as AgentKind)}
              className="terminal-input w-full h-9 rounded-lg px-3 text-xs font-mono outline-none"
            >
              <option value="autonomous">Autonomous Trading Bot</option>
              <option value="mcp">MCP Agent (Claude / Cursor)</option>
              <option value="copy-guard">Execution Guardrail Proxy</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="btn-machined h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Plus className="size-3.5" />
            <span>{creating ? "Creating..." : "Create Agent & Issue Key"}</span>
          </button>
        </form>

        {newKey && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
            <div className="space-y-0.5 min-w-0 flex-1">
              <div className="font-semibold text-emerald-300 flex items-center gap-1.5 font-mono text-[11px]">
                <KeyRound className="size-3.5 shrink-0" />
                <span>AGENT API KEY CREATED (COPY NOW — SHOWN ONCE):</span>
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
            <div key={a.id} className="axon-card p-5 space-y-4 min-w-0 overflow-hidden">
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
                      {KIND_LABELS[a.kind] || a.kind}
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

              <div className="space-y-1.5">
                <div className="h-2.5 w-full rounded bg-[#08090B] border border-white/[0.08] overflow-hidden p-[1px]">
                  <div
                    className="hatched-bar h-full rounded-[3px] transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="font-mono text-[10.5px] text-fg-3 flex flex-wrap justify-between gap-2">
                  <span>
                    Calls: <strong className="text-white num">{rep.signals}</strong> (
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

      {/* Interactive Live MCP Test Console */}
      <div className="terminal-panel overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 bg-white/[0.015]">
          <div>
            <h2 className="font-mono text-xs uppercase tracking-wider font-semibold text-white flex items-center gap-2">
              <Terminal className="size-3.5 text-mint" />
              <span>Live MCP JSON-RPC Test Console (POST /api/mcp)</span>
            </h2>
            <p className="text-[11px] text-fg-3 mt-0.5">
              Invoke the live Streamable HTTP MCP server directly from your browser and inspect real CoinGecko + Mem0 output.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={Boolean(mcpRunning)}
              onClick={() => runMcpTest("list")}
              className="glass-pill rounded-lg px-3 py-1.5 font-mono text-[11px] text-white hover:bg-white/[0.08] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {mcpRunning === "list" ? (
                <RefreshCw className="size-3 animate-spin" />
              ) : (
                <Play className="size-3 text-mint" />
              )}
              <span>Test tools/list</span>
            </button>
            <button
              type="button"
              disabled={Boolean(mcpRunning)}
              onClick={() => runMcpTest("trade")}
              className="btn-machined rounded-lg px-3 py-1.5 font-mono text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {mcpRunning === "trade" ? (
                <RefreshCw className="size-3 animate-spin" />
              ) : (
                <Play className="size-3" />
              )}
              <span>Test versal_check_trade (JUP)</span>
            </button>
          </div>
        </div>

        {(mcpError || mcpOutput) && (
          <div className="p-4 sm:p-5">
            {mcpError ? (
              <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-3 font-mono text-xs text-rose-300 break-words [overflow-wrap:anywhere]">
                {mcpError}
              </div>
            ) : (
              <pre className="rounded-xl border border-white/[0.08] bg-[#08090B] p-4 text-[11px] text-emerald-200/95 overflow-x-auto max-w-full max-h-80 scroll-panel font-mono">
                {mcpOutput}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* Tabbed Agent SDK & MCP Integration Snippets */}
      <div className="terminal-panel p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Connect Autonomous Agents via MCP (
              <code className="font-mono text-mint">/api/mcp</code>) or REST
            </h2>
            <p className="text-xs text-fg-2 mt-0.5">
              6 MCP tools: <code className="font-mono text-white">versal_check_trade</code>,{" "}
              <code className="font-mono text-white">versal_token_due_diligence</code>,{" "}
              <code className="font-mono text-white">versal_register_signal</code>,{" "}
              <code className="font-mono text-white">versal_get_reputation</code>,{" "}
              <code className="font-mono text-white">versal_verify_receipt</code>, and{" "}
              <code className="font-mono text-white">versal_report_execution</code>.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#08090B] p-0.5">
              {(
                [
                  { id: "mcp", label: "MCP Config" },
                  { id: "ts", label: "TypeScript" },
                  { id: "curl", label: "cURL" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSnippetTab(tab.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-mono text-[10.5px] font-medium transition-colors cursor-pointer",
                    snippetTab === tab.id
                      ? "bg-[#F4F5F7] text-[#090A0D] font-semibold"
                      : "text-fg-2 hover:text-white"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(activeSnippet);
                setCopiedSnippet(true);
                setTimeout(() => setCopiedSnippet(false), 1500);
              }}
              className="glass-pill rounded-lg px-3 py-1.5 font-mono text-[11px] text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedSnippet ? <Check className="size-3.5 text-mint" /> : <Copy className="size-3.5" />}
              <span>{copiedSnippet ? "Copied" : "Copy"}</span>
            </button>
          </div>
        </div>

        <pre className="rounded-xl border border-white/[0.08] bg-[#08090B] p-3.5 text-[11px] text-white/90 overflow-x-auto max-w-full font-mono">
          {activeSnippet}
        </pre>

        <div className="font-mono text-[11px] text-fg-3 break-all">
          REST Endpoint: <code className="text-white/85">POST {origin}/api/v1/arbiter/check</code>{" "}
          with header <code className="text-white/85">x-api-key: vsl_live_...</code>
        </div>
      </div>
    </div>
  );
}
