import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { createAgent, ensureDefaultAgents, getAgentReputation, listAgents } from "@/lib/arbiter/agents";

const CreateSchema = z.object({
  name: z.string().min(2).max(48),
  kind: z.enum(["autonomous", "mcp", "copy-guard", "bot"]).default("autonomous"),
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
});

export async function GET() {
  try {
    const session = await auth();
    const ownerId = session?.user?.id || null;
    const agents = ownerId ? await ensureDefaultAgents(ownerId) : await listAgents(null);
    const reputations = await Promise.all(agents.map((a) => getAgentReputation(a.id)));
    const enriched = agents.map((a, i) => ({
      ...a,
      apiKeyHash: undefined,
      reputation: reputations[i],
    }));
    return NextResponse.json({ ok: true, agents: enriched });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Sign in with Google to register agents" }, { status: 401 });
    }
    const raw = await req.json();
    const parsed = CreateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid agent details" }, { status: 400 });
    }
    const { agent, apiKey } = await createAgent({
      ownerId: session.user.id,
      name: parsed.data.name,
      kind: parsed.data.kind,
      mandate: parsed.data.mandate,
      withApiKey: true,
    });
    const reputation = await getAgentReputation(agent.id);
    return NextResponse.json({
      ok: true,
      agent: { ...agent, apiKeyHash: undefined, reputation },
      apiKey, // returned once on creation
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
