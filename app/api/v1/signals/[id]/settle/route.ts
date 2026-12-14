import { NextResponse } from "next/server";
import { settleSignal } from "@/lib/arbiter/signals";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const force = Boolean(body?.force);
    const result = await settleSignal(id, { force });
    return NextResponse.json({ ok: result.settled, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
