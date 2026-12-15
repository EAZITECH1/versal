import React from "react";
import Link from "next/link";

interface LogoMarkProps {
  size?: number;
  className?: string;
  id?: string;
}

export function LogoMark({ size = 26, className = "", id = "versalLogo" }: LogoMarkProps) {
  const vGradId = `${id}-v`;
  const dropGradId = `${id}-drop`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={vGradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" style={{ stopColor: "var(--logo-v-start, #FFFFFF)" }} />
          <stop offset="100%" style={{ stopColor: "var(--logo-v-end, #CBD5E1)" }} />
        </linearGradient>
        <linearGradient id={dropGradId} x1="0.5" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#2DD4BF" />
        </linearGradient>
      </defs>
      {/* Precision machined geometric V shield mark */}
      <path
        d="M3.5 5.5H9.2L14 16.8L18.8 5.5H24.5L16.3 23.5H11.7L3.5 5.5Z"
        fill={`url(#${vGradId})`}
      />
      {/* Matching emerald-to-mint water droplet nestled inside the V */}
      <path
        d="M14 5.2C14 5.2 17.3 9.7 17.3 12C17.3 13.85 15.82 15.3 14 15.3C12.18 15.3 10.7 13.85 10.7 12C10.7 9.7 14 5.2 14 5.2Z"
        fill={`url(#${dropGradId})`}
      />
      <path
        d="M13.1 10.6C12.6 11.4 12.6 12.4 13.2 13"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface LogoProps {
  markSize?: number;
  textSize?: string;
  showText?: boolean;
  href?: string;
  className?: string;
}

export function Logo({
  markSize = 26,
  textSize = "text-[17px]",
  showText = true,
  href = "/",
  className = "",
}: LogoProps) {
  const content = (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={markSize} />
      {showText && (
        <span className={`font-semibold tracking-tight text-white uppercase text-[15px] ${textSize}`}>
          Versal
        </span>
      )}
    </span>
  );

  if (href) {
    return (
      <Link href={href} className="inline-flex items-center focus-visible:outline-electric-hi">
        {content}
      </Link>
    );
  }

  return content;
}
