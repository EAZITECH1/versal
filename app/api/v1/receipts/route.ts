import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listReceipts } from "@/lib/arbiter/receipts";

export async function GET(req: Request) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const agentId = searchParams.get("agentId")?.trim() || null;
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 40));

    // When signed in and no specific agentId filter is passed, show user's receipts + public playground ones
    const receipts = await listReceipts({
      ownerId: agentId ? null : null,
      agentId,
      limit,
    });

    const filtered =
      session?.user?.id && !agentId
        ? receipts.filter((r) => r.ownerId === session.user!.id || r.ownerId === null)
        : receipts;

    return NextResponse.json({
      ok: true,
      count: filtered.length,
      receipts: filtered,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
