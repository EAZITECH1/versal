/**
 * Browser-side receipt hash verifier using WebCrypto SHA-256.
 * Powers the public /verify/[id] page and interactive Tamper Test.
 */
import { receiptPayloadForHash } from "@/lib/arbiter/hash";
import type { Receipt } from "@/lib/arbiter/types";

export async function sha256HexBrowser(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyReceiptInBrowser(receipt: Receipt): Promise<{
  computedHash: string;
  storedHash: string;
  valid: boolean;
}> {
  const payload = receiptPayloadForHash(receipt);
  const computedHash = await sha256HexBrowser(payload);
  return {
    computedHash,
    storedHash: receipt.hash,
    valid: computedHash === receipt.hash,
  };
}
