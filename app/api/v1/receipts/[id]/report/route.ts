import { NextResponse } from "next/server";
import { z } from "zod";
import { saveExecutionReport } from "@/lib/arbiter/receipts";

const BodySchema = z.object({
  action: z.enum(["executed", "skipped"]),
  txSignature: z.string().optional(),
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
      return NextResponse.json({ error: "Invalid execution report" }, { status: 400 });
    }
    const result = await saveExecutionReport(id, parsed.data);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
