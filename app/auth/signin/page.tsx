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
    <div className="min-h-screen bg-[#05060D] text-white flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-[390px] text-center space-y-6">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <LogoMark size={32} id="signinLogoMark" />
          <span className="text-[18px] font-semibold tracking-tight text-white">
            Versal
          </span>
        </Link>

        <p className="text-[15px] text-white/60 leading-relaxed">
          Sign in to open your Versal Arbiter Console, manage AI agent API keys, and inspect Mem0 risk memory.
        </p>

        <button
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full inline-flex items-center justify-between pl-6 pr-2 py-2.5 rounded-full bg-[#F7F5EE] hover:bg-white text-[#05060D] text-[14px] font-semibold transition-colors disabled:opacity-60 cursor-pointer"
        >
          <span>{loading ? "Redirecting to Google..." : "Continue with Google"}</span>
          <span className="w-8 h-8 rounded-full bg-[#05060D] text-[#F7F5EE] flex items-center justify-center">
            <ArrowRight className="w-4 h-4" />
          </span>
        </button>

        <p className="text-[11px] text-white/40">
          AI agents authenticate directly via <code className="text-white/60">x-api-key</code> or{" "}
          <code className="text-white/60">/api/mcp</code>. Data by Coingecko API.
        </p>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#05060D] text-white flex items-center justify-center">
          <div className="w-5 h-5 rounded-full border-2 border-[#2F6BFF] border-t-transparent animate-spin" />
        </div>
      }
    >
      <SignInContent />
    </Suspense>
  );
}
