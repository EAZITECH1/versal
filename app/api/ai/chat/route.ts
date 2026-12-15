import { NextResponse } from "next/server";
import { resolveCaller } from "@/lib/arbiter/auth-context";
import { listReceipts } from "@/lib/arbiter/receipts";
import { listSignals } from "@/lib/arbiter/signals";
import { recall } from "@/lib/server/memory";
import { resolveSolanaToken } from "@/lib/arbiter/engine";
import { chat } from "@/lib/server/llm";
import { formatUsd } from "@/lib/utils";
import type { ChatMessage } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const { prompt } = (await req.json()) as { prompt?: string };
    if (!prompt?.trim()) {
      return NextResponse.json({ error: "Missing prompt" }, { status: 400 });
    }

    const caller = await resolveCaller(req);
    const [receipts, signals, agentMems, globalMems] = await Promise.all([
      listReceipts({ ownerId: caller.ownerId, limit: 8 }),
      listSignals({ ownerId: caller.ownerId, limit: 8 }),
      recall(prompt, { scope: "agent", agentId: caller.agentId, topK: 4 }),
      recall(prompt, { scope: "global", topK: 3 }),
    ]);

    const mintMatch = prompt.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/);
    const dollarMatch = prompt.match(/\$([A-Za-z][A-Za-z0-9]{1,10})\b/);
    const tickerMatch = prompt.match(/\b(SOL|JUP|BONK|WIF|RAY|PYTH|TSLAX|NVDAX|USDY)\b/i);
    const tokenQuery = mintMatch?.[0] || dollarMatch?.[1] || tickerMatch?.[1] || null;

    let liveTokenContext = "No specific Solana token queried in prompt.";
    const citations: string[] = [];

    if (tokenQuery) {
      const res = await resolveSolanaToken(tokenQuery).catch(() => null);
      if (res?.resolved && res.pools[0]) {
        const p = res.pools[0];
        liveTokenContext = `Live CoinGecko snapshot for ${res.resolved.symbol} (${res.resolved.mint}):
• Price: ${formatUsd(res.tokenSnap?.priceUsd ?? p.baseTokenPriceUsd)} | 24h: ${p.priceChange24hPct.toFixed(2)}%
• Top Pool (${p.dex}): Reserve ${formatUsd(p.reserveUsd, { compact: true })} | 24h Vol ${formatUsd(p.volume24hUsd, { compact: true })}
• Security: GT Score ${res.security?.gtScore ?? "N/A"} | Mint Auth: ${res.security?.mintAuthority ?? "?"} | Freeze Auth: ${res.security?.freezeAuthority ?? "?"} | RWA: ${res.resolved.isRwa}`;
        citations.push(`CoinGecko:${res.resolved.symbol}`);
      }
    }

    const receiptSummary =
      receipts
        .slice(0, 5)
        .map(
          (r) =>
            `• ${r.id} [${r.verdict}] ${r.intent.side.toUpperCase()} $${r.intent.sizeUsd} ${r.token?.symbol || r.intent.token} (${r.reasons[0] || "OK"})`
        )
        .join("\n") || "None yet.";

    const signalSummary =
      signals
        .slice(0, 5)
        .map(
          (s) =>
            `• ${s.symbol} LONG @ ${formatUsd(s.entry)} -> Target ${formatUsd(s.target)} / Stop ${formatUsd(s.stop)} [${s.outcome}]`
        )
        .join("\n") || "None yet.";

    const memSummary =
      [...agentMems, ...globalMems]
        .slice(0, 5)
        .map((m) => `• [${m.scope}${m.receiptHash ? ` #${m.receiptHash.slice(0, 8)}` : ""}] ${m.text}`)
        .join("\n") || "No matching Mem0 records.";

    if (receipts[0]) citations.push(receipts[0].id);
    if (agentMems.length + globalMems.length > 0) citations.push("Mem0");

    const system = `You are the Versal AI Partner — a grounded Solana trading arbiter assistant.
STRICT RULES:
- Cite ONLY facts, prices, receipt IDs, and memories present in the context below. Never invent prices or metrics.
- Explain clearly why Versal approved, cautioned, or vetoed trades, and highlight real pool liquidity/slippage risk.`;

    const userMsg = `User question: ${prompt}

${liveTokenContext}

Recent Versal Arbiter Receipts:
${receiptSummary}

Active/Settled Signals:
${signalSummary}

Mem0 Recalled Lessons:
${memSummary}`;

    const answer = await chat(system, userMsg, { maxTokens: 360, temperature: 0.2, timeoutMs: 10_000 });
    const fallback = `Here is the verified context I found:\n\n${liveTokenContext}\n\nRecent receipts: ${receipts.length}. Matching Mem0 lessons: ${agentMems.length + globalMems.length}. Run a check on the Arbiter Console for a signed SHA-256 receipt.`;

    const reply: ChatMessage = {
      id: `msg_${Date.now()}`,
      role: "assistant",
      content: answer || fallback,
      citations,
    };

    return NextResponse.json({ ok: true, reply });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
