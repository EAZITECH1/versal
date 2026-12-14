import { NextResponse } from "next/server";
import { getExecutionReport, getReceipt, verifyReceiptIntegrity } from "@/lib/arbiter/receipts";
import { verifyMemoryByReceipt } from "@/lib/server/memory";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const receipt = await getReceipt(id);
    if (!receipt) {
      return NextResponse.json({ error: `Receipt ${id} not found` }, { status: 404 });
    }
    const [integrity, executionReport, mem0Verification] = await Promise.all([
      verifyReceiptIntegrity(receipt),
      getExecutionReport(id),
      verifyMemoryByReceipt({
        receiptId: receipt.id,
        receiptHash: receipt.hash,
        scope: receipt.mem0Decision?.scope || "agent",
        agentId: receipt.agentId,
        memoryId: receipt.mem0Decision?.id,
      }),
    ]);
    return NextResponse.json({ ok: true, receipt, integrity, executionReport, mem0Verification });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
