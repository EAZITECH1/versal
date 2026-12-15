"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircle2, XOctagon, ShieldAlert, ArrowLeft, Database } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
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
    <div className="min-h-[100dvh] obsidian-grid text-[#F4F5F7] px-4 sm:px-6 py-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
          <Logo markSize={28} />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/dashboard"
              className="glass-pill inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-mono text-xs text-white hover:bg-white/[0.06]"
            >
              <ArrowLeft className="size-3.5" />
              <span>Arbiter Console</span>
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="terminal-panel p-6 space-y-3">
            <div className="skeleton h-6 w-64 rounded" />
            <div className="skeleton h-20 w-full rounded-lg" />
          </div>
        ) : error || !receipt ? (
          <div className="terminal-panel p-8 text-center font-mono text-xs text-rose-300 border-rose-400/35">
            {error || "Receipt not found."}
          </div>
        ) : (
          <>
            <div className="double-bezel">
              <div
                className={cn(
                  "double-bezel-core p-5 space-y-3.5 border",
                  verification?.valid
                    ? "border-emerald-400/35 bg-emerald-500/[0.04]"
                    : "border-rose-400/40 bg-rose-500/[0.06]"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {verification?.valid ? (
                      <CheckCircle2 className="size-6 text-emerald-300 shrink-0" />
                    ) : (
                      <XOctagon className="size-6 text-rose-300 shrink-0" />
                    )}
                    <div>
                      <h1 className="font-mono text-sm sm:text-base font-semibold text-white tracking-tight">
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
                    className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-xs text-amber-300 hover:bg-amber-400/10 cursor-pointer"
                  >
                    <ShieldAlert className="size-3.5" />
                    <span>{tampered ? "Restore Original Receipt" : "Run Tamper Test"}</span>
                  </button>
                </div>

                {/* Mem0 Cross-Check Banner */}
                <div
                  className={cn(
                    "rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs min-w-0",
                    mem0MatchesLive
                      ? "border-sky-400/35 bg-sky-500/10 text-sky-100"
                      : "border-rose-400/40 bg-rose-500/10 text-rose-300"
                  )}
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                    <Database className="size-4 shrink-0 text-sky-300" />
                    <span className="font-mono font-semibold">
                      {tampered
                        ? "Mem0 Record Cross-Check: MISMATCH (TAMPERED)"
                        : mem0Verification?.matched
                        ? `Mem0 Record Verified (${mem0Verification.backend})`
                        : "Mem0 Record Unverified"}
                    </span>
                    <span className="text-[11px] opacity-85 break-words [overflow-wrap:anywhere]">
                      {tampered
                        ? "Computed hash no longer matches the receipt_hash stored in Mem0."
                        : mem0Verification?.detail}
                    </span>
                  </div>
                  {mem0Verification?.memoryId && (
                    <code className="self-start sm:self-center shrink-0 font-mono text-[10px] rounded bg-black/40 border border-white/10 px-2 py-0.5 text-white/90 max-w-full break-all">
                      {mem0Verification.memoryId}
                    </code>
                  )}
                </div>

                {verification && (
                  <div className="rounded-xl border border-white/[0.08] bg-[#08090B] p-3.5 font-mono text-[11px] space-y-1 break-all">
                    <div>
                      <span className="text-fg-3">Stored Hash:   </span>
                      <span className="text-white">{verification.storedHash}</span>
                    </div>
                    <div>
                      <span className="text-fg-3">Computed Hash: </span>
                      <span className={verification.valid ? "text-emerald-300" : "text-rose-300"}>
                        {verification.computedHash}
                      </span>
                    </div>
                    <div>
                      <span className="text-fg-3">Prev Hash:     </span>
                      <span className="text-fg-2">{receipt.prevHash}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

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
