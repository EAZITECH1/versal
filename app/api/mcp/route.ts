import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveCaller } from "@/lib/arbiter/auth-context";
import { analyzeWhyMoved, runArbiterCheck } from "@/lib/arbiter/engine";
import { createVerifiedSignal, SignalVetoError } from "@/lib/arbiter/signals";
import { getAgentReputation } from "@/lib/arbiter/agents";
import { getReceipt, saveExecutionReport, verifyReceiptIntegrity } from "@/lib/arbiter/receipts";

const TOOLS = [
  {
    name: "versal_check_trade",
    description:
      "Run Versal's deterministic pre-trade policy arbiter on a proposed Solana trade using live CoinGecko data and Mem0 risk memory. Returns APPROVE, CAUTION, or VETO plus a tamper-evident SHA-256 receipt.",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string", description: "Solana ticker, name, or mint address (e.g. JUP, BONK, or mint)" },
        side: { type: "string", enum: ["buy", "sell"], default: "buy" },
        sizeUsd: { type: "number", description: "Trade size in USD", default: 1000 },
        wallet: { type: "string", description: "Optional read-only Solana wallet address for position-cap checks" },
        agentId: { type: "string", description: "Optional agent identifier" },
        rationale: { type: "string", description: "Why the agent wants to make this trade" },
      },
      required: ["token"],
    },
  },
  {
    name: "versal_token_due_diligence",
    description:
      "Run full CoinGecko + Solana RPC + Mem0 due diligence on a Solana token (including why-did-it-move metrics and security flags) without persisting a trade verdict.",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string", description: "Solana ticker or mint address" },
        sizeUsd: { type: "number", default: 1000 },
      },
      required: ["token"],
    },
  },
  {
    name: "versal_register_signal",
    description:
      "Register an arbiter-gated 24h LONG trade call for an AI agent on Solana. Automatically vetoes tokens that fail Versal mandate checks.",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string" },
        targetPct: { type: "number", default: 8 },
        stopPct: { type: "number", default: 5 },
        thesis: { type: "string" },
        agentId: { type: "string" },
      },
      required: ["token", "thesis"],
    },
  },
  {
    name: "versal_get_reputation",
    description: "Fetch an agent's verified check counts, VETO breach count, win rate, and 0-100 reputation score.",
    inputSchema: {
      type: "object",
      properties: {
        agentId: { type: "string" },
      },
      required: ["agentId"],
    },
  },
  {
    name: "versal_verify_receipt",
    description: "Fetch any Versal receipt by ID and recompute its SHA-256 hash and chain integrity.",
    inputSchema: {
      type: "object",
      properties: {
        receiptId: { type: "string" },
      },
      required: ["receiptId"],
    },
  },
  {
    name: "versal_report_execution",
    description:
      "Report whether an AI agent executed or skipped a proposed trade after receiving a Versal receipt. Every executed and skipped decision is written to Mem0 Cloud linked to the SHA-256 receipt; executing on a VETO logs a policy breach and penalizes reputation.",
    inputSchema: {
      type: "object",
      properties: {
        receiptId: { type: "string", description: "Versal receipt ID returned by versal_check_trade" },
        action: { type: "string", enum: ["executed", "skipped"], description: "Whether the agent executed or skipped the trade" },
        txSignature: { type: "string", description: "Optional Solana transaction signature if executed" },
      },
      required: ["receiptId", "action"],
    },
  },
];

export async function GET() {
  return NextResponse.json({
    name: "versal-arbiter-mcp",
    version: "1.0.0",
    protocol: "Model Context Protocol (JSON-RPC 2.0 over HTTP)",
    attribution: "Data by Coingecko API",
    tools: TOOLS,
  });
}

async function callTool(name: string, args: Record<string, unknown>, req: Request) {
  switch (name) {
    case "versal_check_trade": {
      const schema = z.object({
        token: z.string().min(1),
        side: z.enum(["buy", "sell"]).default("buy"),
        sizeUsd: z.coerce.number().positive().default(1000),
        wallet: z.string().optional(),
        agentId: z.string().optional(),
        rationale: z.string().optional(),
      });
      const input = schema.parse(args);
      const caller = await resolveCaller(req, input.agentId);
      const receipt = await runArbiterCheck({
        intent: {
          token: input.token,
          side: input.side,
          sizeUsd: input.sizeUsd,
          wallet: input.wallet,
          rationale: input.rationale,
        },
        agentId: caller.agentId,
        ownerId: caller.ownerId,
        mandateOverride: caller.mandate,
        persist: true,
      });
      return {
        verdict: receipt.verdict,
        assetTier: receipt.token?.assetTier || receipt.snapshot?.assetTier || "long-tail",
        safetyScore: receipt.snapshot?.safetyScore || null,
        executionAdvisory: receipt.snapshot?.executionAdvisory || null,
        receiptId: receipt.id,
        hash: receipt.hash,
        solanaSlot: receipt.solana.slot,
        reasons: receipt.reasons,
        explanation: receipt.explanation,
        snapshot: receipt.snapshot,
        rules: receipt.rules.map((r) => ({ id: r.id, name: r.name, status: r.status, observed: r.observed })),
        memories: receipt.memories,
      };
    }

    case "versal_token_due_diligence": {
      const schema = z.object({
        token: z.string().min(1),
        sizeUsd: z.coerce.number().positive().default(1000),
      });
      const input = schema.parse(args);
      const [check, moved] = await Promise.all([
        runArbiterCheck({
          intent: { token: input.token, side: "buy", sizeUsd: input.sizeUsd },
          agentId: "mcp-research",
          ownerId: null,
          persist: false,
        }),
        analyzeWhyMoved(input.token, "mcp-research"),
      ]);
      return {
        token: check.token,
        verdict: check.verdict,
        whyMoved: moved.summary,
        metrics: moved.metrics,
        rules: check.rules,
        memories: check.memories,
      };
    }

    case "versal_register_signal": {
      const schema = z.object({
        token: z.string().min(1),
        targetPct: z.coerce.number().positive().default(8),
        stopPct: z.coerce.number().positive().default(5),
        thesis: z.string().min(2),
        agentId: z.string().optional(),
      });
      const input = schema.parse(args);
      const caller = await resolveCaller(req, input.agentId);
      try {
        const res = await createVerifiedSignal({
          token: input.token,
          targetPct: input.targetPct,
          stopPct: input.stopPct,
          thesis: input.thesis,
          agentId: caller.agentId,
          ownerId: caller.ownerId,
        });
        return { registered: true, signal: res.signal, receiptId: res.receipt.id };
      } catch (err) {
        if (err instanceof SignalVetoError) {
          return { registered: false, vetoed: true, error: err.message, receiptId: err.receipt.id };
        }
        throw err;
      }
    }

    case "versal_get_reputation": {
      const { agentId } = z.object({ agentId: z.string().min(1) }).parse(args);
      return await getAgentReputation(agentId);
    }

    case "versal_verify_receipt": {
      const { receiptId } = z.object({ receiptId: z.string().min(1) }).parse(args);
      const receipt = await getReceipt(receiptId);
      if (!receipt) return { found: false, receiptId };
      const integrity = await verifyReceiptIntegrity(receipt);
      return { found: true, integrity, verdict: receipt.verdict, token: receipt.token, solana: receipt.solana };
    }

    case "versal_report_execution": {
      const input = z
        .object({
          receiptId: z.string().min(1),
          action: z.enum(["executed", "skipped"]),
          txSignature: z.string().optional(),
        })
        .parse(args);
      return await saveExecutionReport(input.receiptId, {
        action: input.action,
        txSignature: input.txSignature,
      });
    }

    default:
      throw new Error(`Unknown MCP tool: ${name}`);
  }
}

export async function POST(req: Request) {
  let id: string | number | null = null;
  try {
    const body = await req.json();
    id = body?.id ?? null;
    const method: string = body?.method || "";
    const params = body?.params || {};

    if (method === "initialize") {
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "versal-arbiter", version: "1.0.0" },
        },
      });
    }

    if (method === "notifications/initialized") {
      return new NextResponse(null, { status: 202 });
    }

    if (method === "ping") {
      return NextResponse.json({ jsonrpc: "2.0", id, result: {} });
    }

    if (method === "tools/list") {
      return NextResponse.json({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    }

    if (method === "tools/call") {
      const toolName = String(params?.name || "");
      const toolArgs = (params?.arguments || {}) as Record<string, unknown>;
      const data = await callTool(toolName, toolArgs, req);
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        },
      });
    }

    return NextResponse.json(
      { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32000, message: err instanceof Error ? err.message : String(err) },
      },
      { status: 500 }
    );
  }
}
