import { NextResponse } from "next/server";
import { getAgentReputation } from "@/lib/arbiter/agents";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const reputation = await getAgentReputation(id);
    return NextResponse.json({ ok: true, reputation });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
