import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { resolveCaller } from "@/lib/arbiter/auth-context";
import {
  isMem0Configured,
  listMemories,
  recall,
  remember,
  type MemoryKind,
  type Severity,
} from "@/lib/server/memory";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get("query")?.trim();
    const scope = searchParams.get("scope") === "global" ? "global" : "agent";
    const caller = await resolveCaller(req, searchParams.get("agentId"));

    if (query) {
      const results = await recall(query, {
        scope,
        agentId: caller.agentId,
        topK: 8,
      });
      return NextResponse.json({
        ok: true,
        mem0Configured: isMem0Configured(),
        scope,
        agentId: caller.agentId,
        results,
      });
    }

    const [agentMemories, globalMemories] = await Promise.all([
      listMemories("agent", caller.agentId, 80),
      listMemories("global", undefined, 80),
    ]);

    return NextResponse.json({
      ok: true,
      mem0Configured: isMem0Configured(),
      agentId: caller.agentId,
      agentMemories,
      globalMemories,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const caller = await resolveCaller(req, body?.agentId);

    const session = await auth();
    if (!session?.user?.id && caller.via === "public") {
      return NextResponse.json(
        { error: "Sign in or provide an agent API key to add memories" },
        { status: 401 }
      );
    }

    const text = String(body?.text || "").trim();
    if (!text) {
      return NextResponse.json({ error: "text is required" }, { status: 400 });
    }

    const scope = body?.scope === "global" ? "global" : "agent";
    const kind: MemoryKind = body?.kind || "note";
    const severity: Severity = body?.severity || "info";

    const res = await remember({
      text,
      scope,
      agentId: caller.agentId,
      kind,
      severity,
      mint: body?.mint?.trim() || undefined,
      symbol: body?.symbol?.trim() || undefined,
      receiptHash: body?.receiptHash?.trim() || undefined,
    });

    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
