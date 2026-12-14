"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircle2, XOctagon, ShieldAlert, ArrowLeft, Database } from "lucide-react";
import { Logo } from "@/components/Logo";
import { GlassCard } from "@/components/GlassCard";
import { ReceiptView } from "@/components/arbiter/ReceiptView";
import { verifyReceiptInBrowser } from "@/lib/arbiter/verify-client";
import { cn } from "@/lib/utils";
import type { Mem0Verification, Receipt } from "@/lib/arbiter/types";

export default function PublicVerifyPage() {
  const params = useParams<{ id: string }>();
  const receiptId = params?.id || "";

  const [receipt, setReceipt] = React.useState<Receipt | null>(null);
  const [tampered, setTampered] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [verification, setVerification] = React.useState<{
    computedHash: string;
    storedHash: string;
    valid: boolean;
  } | null>(null);
  const [chainValid, setChainValid] = React.useState<boolean | null>(null);
  const [mem0Verification, setMem0Verification] = React.useState<Mem0Verification | null>(null);

  React.useEffect(() => {
    if (!receiptId) return;
    setLoading(true);
    fetch(`/api/v1/receipts/${encodeURIComponent(receiptId)}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok || !d.receipt) throw new Error(d.error || "Receipt not found");
        setReceipt(d.receipt);
        setChainValid(Boolean(d.integrity?.chainValid));
        setMem0Verification(d.mem0Verification || null);
        const res = await verifyReceiptInBrowser(d.receipt);
        setVerification(res);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load receipt"))
      .finally(() => setLoading(false));
  }, [receiptId]);

  const toggleTamperTest = async () => {
    if (!receipt) return;
    const nextTampered = !tampered;
    setTampered(nextTampered);
    const candidate: Receipt = nextTampered
      ? {
          ...receipt,
          verdict: receipt.verdict === "VETO" ? "APPROVE" : "VETO",
          explanation: "[TAMPERED IN BROWSER] Verdict modified after issuance.",
        }
      : receipt;
    const res = await verifyReceiptInBrowser(candidate);
    setVerification(res);
  };

  const mem0MatchesLive = Boolean(mem0Verification?.matched && verification?.valid && !tampered);

  return (
    <div className="min-h-screen bg-[#060913] text-white px-4 sm:px-6 py-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Logo markSize={28} />
          <Link
            href="/dashboard"
            className="glass-pill inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs text-white hover:bg-white/10"
          >
            <ArrowLeft className="size-3.5" />
            <span>Arbiter Console</span>
          </Link>
        </div>

        {loading ? (
          <GlassCard className="p-8 text-center text-xs text-fg-2">
            Fetching receipt and verifying SHA-256 hash + Mem0 record…
          </GlassCard>
        ) : error || !receipt ? (
          <GlassCard className="p-8 text-center text-xs text-coral">
            {error || "Receipt not found."}
          </GlassCard>
        ) : (
          <>
            <GlassCard
              className={cn(
                "p-5 space-y-3 border",
                verification?.valid ? "border-mint/40 bg-mint/[0.06]" : "border-coral/45 bg-coral/[0.08]"
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {verification?.valid ? (
                    <CheckCircle2 className="size-6 text-mint" />
                  ) : (
                    <XOctagon className="size-6 text-coral" />
                  )}
                  <div>
                    <h1 className="text-base sm:text-lg font-semibold text-white">
                      {verification?.valid
                        ? "HASH VERIFIED IN BROWSER (UNALTERED)"
                        : "TAMPER DETECTED — HASH MISMATCH"}
                    </h1>
                    <p className="text-xs text-fg-2">
                      Recomputed client-side via WebCrypto SHA-256 · Chain integrity:{" "}
                      <strong className="text-white">
                        {chainValid ? "Linked to previous receipt" : "Broken link"}
                      </strong>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={toggleTamperTest}
                  className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs text-amber-300 hover:bg-amber-400/10 cursor-pointer"
                >
                  <ShieldAlert className="size-3.5" />
                  <span>{tampered ? "Restore Original Receipt" : "Run Tamper Test"}</span>
                </button>
              </div>

              {/* Mem0 Cross-Check Banner */}
              <div
                className={cn(
                  "rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs",
                  mem0MatchesLive
                    ? "border-purple-400/35 bg-purple-500/10 text-purple-100"
                    : "border-coral/40 bg-coral/10 text-coral"
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Database className="size-4 shrink-0 text-purple-300" />
                  <span className="font-semibold">
                    {tampered
                      ? "Mem0 Record Cross-Check: MISMATCH (TAMPERED)"
                      : mem0Verification?.matched
                      ? `Mem0 Record Verified (${mem0Verification.backend})`
                      : "Mem0 Record Unverified"}
                  </span>
                  <span className="text-[11px] opacity-80 truncate">
                    {tampered
                      ? "Computed hash no longer matches the receipt_hash stored in Mem0."
                      : mem0Verification?.detail}
                  </span>
                </div>
                {mem0Verification?.memoryId && (
                  <code className="font-mono text-[10px] rounded bg-black/30 px-2 py-0.5 text-white/90">
                    {mem0Verification.memoryId}
                  </code>
                )}
              </div>

              {verification && (
                <div className="rounded-xl border border-white/10 bg-[#060913]/80 p-3 font-mono text-[11px] space-y-1 break-all">
                  <div>
                    <span className="text-fg-3">Stored Hash:   </span>
                    <span className="text-white">{verification.storedHash}</span>
                  </div>
                  <div>
                    <span className="text-fg-3">Computed Hash: </span>
                    <span className={verification.valid ? "text-mint" : "text-coral"}>
                      {verification.computedHash}
                    </span>
                  </div>
                  <div>
                    <span className="text-fg-3">Prev Hash:     </span>
                    <span className="text-fg-2">{receipt.prevHash}</span>
                  </div>
                </div>
              )}
            </GlassCard>

            <ReceiptView
              receipt={
                tampered
                  ? {
                      ...receipt,
                      verdict: receipt.verdict === "VETO" ? "APPROVE" : "VETO",
                      explanation: "[TAMPERED IN BROWSER] Verdict modified after issuance.",
                    }
                  : receipt
              }
              showActions={false}
            />
          </>
        )}
      </div>
    </div>
  );
}
