import { NextResponse } from "next/server";
import { getCoinGeckoMode } from "@/lib/server/coingecko";
import { isMem0Configured } from "@/lib/server/memory";
import { isLlmConfigured } from "@/lib/server/llm";
import { storageBackend } from "@/lib/server/kv";
import { getCurrentSlot, rpcLabel } from "@/lib/server/solana";

export async function GET() {
  const [cg, slot] = await Promise.all([
    Promise.resolve(getCoinGeckoMode()),
    getCurrentSlot(),
  ]);

  return NextResponse.json({
    ok: true,
    app: "Versal",
    coingecko: cg,
    mem0: { configured: isMem0Configured(), mode: isMem0Configured() ? "mem0-cloud" : "local-mirror" },
    llm: { configured: isLlmConfigured() },
    storage: { backend: storageBackend },
    solana: { rpc: rpcLabel(), slot: slot.slot, fetchedAt: slot.fetchedAt },
    attribution: "Data by Coingecko API",
  });
}
