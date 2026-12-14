import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { resolveCaller } from "@/lib/arbiter/auth-context";
import { createVerifiedSignal, listSignals, SignalVetoError } from "@/lib/arbiter/signals";

const CreateSchema = z.object({
  receiptId: z.string().optional(),
  token: z.string().optional(),
  sizeUsd: z.coerce.number().positive().optional(),
  targetPct: z.coerce.number().positive().max(200).default(8),
  stopPct: z.coerce.number().positive().max(80).default(5),
  thesis: z.string().min(2).max(600),
  agentId: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 40));

    const all = await listSignals({ limit });
    const filtered = session?.user?.id
      ? all.filter((s) => s.ownerId === session.user!.id || s.ownerId === null)
      : all;

    return NextResponse.json({ ok: true, count: filtered.length, signals: filtered });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const raw = await req.json();
    const parsed = CreateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid signal payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const caller = await resolveCaller(req, parsed.data.agentId);
    const result = await createVerifiedSignal({
      ...parsed.data,
      agentId: caller.agentId,
      ownerId: caller.ownerId,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof SignalVetoError) {
      return NextResponse.json(
        { ok: false, error: err.message, vetoed: true, receipt: err.receipt },
        { status: 422 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
