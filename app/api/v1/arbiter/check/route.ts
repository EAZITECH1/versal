import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveCaller } from "@/lib/arbiter/auth-context";
import { runArbiterCheck } from "@/lib/arbiter/engine";

const CheckSchema = z.object({
  token: z.string().min(1, "token is required"),
  side: z.enum(["buy", "sell"]).default("buy"),
  sizeUsd: z.coerce.number().positive().max(100_000_000).default(1000),
  wallet: z.string().optional(),
  rationale: z.string().max(1000).optional(),
  agentId: z.string().optional(),
  mandate: z
    .object({
      minLiquidityUsd: z.coerce.number().min(0).optional(),
      warnLiquidityUsd: z.coerce.number().min(0).optional(),
      warnSlippagePct: z.coerce.number().min(0).max(100).optional(),
      maxSlippagePct: z.coerce.number().min(0).max(100).optional(),
      minPoolAgeHours: z.coerce.number().min(0).optional(),
      maxTop10HolderPct: z.coerce.number().min(0).max(100).optional(),
      maxPositionPct: z.coerce.number().min(1).max(100).optional(),
      vetoFreezeAuthority: z.boolean().optional(),
      cautionMintAuthority: z.boolean().optional(),
    })
    .optional(),
  persist: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const raw = await req.json();
    const parsed = CheckSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid arbiter request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const caller = await resolveCaller(req, body.agentId);

    const receipt = await runArbiterCheck({
      intent: {
        token: body.token,
        side: body.side,
        sizeUsd: body.sizeUsd,
        wallet: body.wallet,
        rationale: body.rationale,
      },
      agentId: caller.agentId,
      ownerId: caller.ownerId,
      mandateOverride: { ...(caller.mandate || {}), ...(body.mandate || {}) },
      persist: body.persist ?? true,
    });

    return NextResponse.json({
      ok: true,
      verdict: receipt.verdict,
      receiptId: receipt.id,
      verifyUrl: `/verify/${receipt.id}`,
      receipt,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
