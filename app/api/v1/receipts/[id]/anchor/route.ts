import { NextResponse } from "next/server";
import { z } from "zod";
import { saveAnchor } from "@/lib/arbiter/receipts";

const BodySchema = z.object({
  txSignature: z.string().min(20),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const raw = await req.json();
    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid Solana txSignature required" }, { status: 400 });
    }
    const receipt = await saveAnchor(id, parsed.data.txSignature);
    if (!receipt) {
      return NextResponse.json({ error: `Receipt ${id} not found` }, { status: 404 });
    }
    return NextResponse.json({ ok: true, receipt });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
