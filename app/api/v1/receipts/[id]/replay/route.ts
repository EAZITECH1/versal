import { NextResponse } from "next/server";
import { buildDisputeReplay } from "@/lib/arbiter/receipts";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const replay = await buildDisputeReplay(id);
    if (!replay) {
      return NextResponse.json({ error: `Receipt ${id} not found` }, { status: 404 });
    }
    return NextResponse.json({ ok: true, replay });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
