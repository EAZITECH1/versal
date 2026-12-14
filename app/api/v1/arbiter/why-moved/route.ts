import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveCaller } from "@/lib/arbiter/auth-context";
import { analyzeWhyMoved } from "@/lib/arbiter/engine";

const BodySchema = z.object({
  token: z.string().min(1),
  agentId: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const raw = await req.json();
    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "token is required" }, { status: 400 });
    }
    const caller = await resolveCaller(req, parsed.data.agentId);
    const analysis = await analyzeWhyMoved(parsed.data.token, caller.agentId);
    return NextResponse.json({ ok: true, ...analysis });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
