import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAgent, getAgentReputation, updateAgentMandate } from "@/lib/arbiter/agents";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const agent = await getAgent(id);
    if (!agent) {
      return NextResponse.json({ error: `Agent ${id} not found` }, { status: 404 });
    }
    const reputation = await getAgentReputation(id);
    return NextResponse.json({ ok: true, agent: { ...agent, apiKeyHash: undefined }, reputation });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const { id } = await context.params;
    const body = await req.json();
    const updated = await updateAgentMandate(id, session.user.id, body?.mandate || body);
    if (!updated) {
      return NextResponse.json({ error: `Agent ${id} not found` }, { status: 404 });
    }
    return NextResponse.json({ ok: true, agent: { ...updated, apiKeyHash: undefined } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: msg.startsWith("Forbidden") ? 403 : 500 });
  }
}
