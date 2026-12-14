"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";

function ErrorContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error");

  return (
    <div className="min-h-[100dvh] obsidian-grid text-[#F4F5F7] flex flex-col justify-center items-center px-4 py-8">
      <div className="double-bezel w-full max-w-md">
        <div className="double-bezel-core p-8 text-center space-y-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-fg-3">
            [ AUTHENTICATION NOTICE ]
          </div>
          <h1 className="text-xl font-medium text-white">Sign-In Interrupted</h1>
          <p className="text-xs text-fg-2 leading-relaxed">
            {error === "Configuration"
              ? "Google OAuth is not configured yet. Check AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET in environment variables."
              : error === "access_denied"
              ? "You cancelled the Google sign-in request."
              : error
              ? `An issue occurred during authentication: ${error}`
              : "An unexpected error occurred during sign-in."}
          </p>
          <div className="pt-2 flex flex-col gap-2.5">
            <Link
              href="/auth/signin"
              className="btn-machined inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold"
            >
              <RefreshCw className="size-3.5" />
              <span>Try Again</span>
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 font-mono text-xs text-fg-3 hover:text-white transition-colors py-1"
            >
              <ArrowLeft className="size-3.5" />
              <span>Return to Home</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AuthErrorPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-[100dvh] bg-[#08090B] flex items-center justify-center text-white">
          <div className="size-6 animate-spin rounded-full border-2 border-white border-t-transparent" />
        </div>
      }
    >
      <ErrorContent />
    </React.Suspense>
  );
}
