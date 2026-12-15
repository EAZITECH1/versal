"use client";

import { signIn } from "next-auth/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ArrowRight } from "lucide-react";
import { LogoMark } from "@/components/Logo";

function SignInContent() {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";
  const [loading, setLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    await signIn("google", { callbackUrl });
  };

  return (
    <div className="min-h-[100dvh] obsidian-grid text-[#F4F5F7] flex flex-col items-center justify-center p-6">
      <div className="double-bezel w-full max-w-[420px]">
        <div className="double-bezel-core p-7 sm:p-8 text-center space-y-6">
          <div className="space-y-2">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <LogoMark size={30} id="signinLogoMark" />
              <span className="text-[16px] font-semibold tracking-[0.06em] uppercase text-white">
                Versal
              </span>
            </Link>
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-fg-3">
              [ AGENT OPERATOR CONSOLE ]
            </div>
          </div>

          <p className="text-sm text-fg-2 leading-relaxed">
            Sign in as an agent operator to configure deterministic mandates, issue API keys, and audit Mem0 risk memory.
          </p>

          <button
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="group btn-machined w-full inline-flex items-center justify-between pl-5 pr-2 py-2 rounded-full text-[13.5px] font-semibold disabled:opacity-60 cursor-pointer"
          >
            <span>{loading ? "Redirecting to Google..." : "Continue with Google"}</span>
            <span className="size-8 rounded-full bg-[#090A0D] text-white flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5">
              <ArrowRight className="size-4" />
            </span>
          </button>

          <p className="font-mono text-[10.5px] text-fg-3 leading-relaxed">
            AI agents connect directly via <code className="text-white/75">x-api-key</code> or{" "}
            <code className="text-white/75">/api/mcp</code>. Data by Coingecko API.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-[#08090B] text-white flex items-center justify-center">
          <div className="size-5 rounded-full border-2 border-white border-t-transparent animate-spin" />
        </div>
      }
    >
      <SignInContent />
    </Suspense>
  );
}
