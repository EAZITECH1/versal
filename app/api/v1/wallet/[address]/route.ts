import { NextResponse } from "next/server";
import { getWalletSnapshot, isLikelySolanaAddress } from "@/lib/server/solana";

export async function GET(
  _req: Request,
  context: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await context.params;
    if (!isLikelySolanaAddress(address)) {
      return NextResponse.json({ error: "Invalid Solana wallet address" }, { status: 400 });
    }
    const wallet = await getWalletSnapshot(address);
    return NextResponse.json({ ok: true, wallet });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
