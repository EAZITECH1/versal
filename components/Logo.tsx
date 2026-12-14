import React from "react";
import Link from "next/link";

interface LogoMarkProps {
  size?: number;
  className?: string;
  id?: string;
}

export function LogoMark({ size = 26, className = "", id = "versalLogoGrad" }: LogoMarkProps) {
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
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="55%" stopColor="#2F6BFF" />
          <stop offset="100%" stopColor="#6D5EF5" />
        </linearGradient>
      </defs>
      {/* Geometric V shield mark for Versal */}
      <path
        d="M3.5 5.5H9.2L14 16.8L18.8 5.5H24.5L16.3 23.5H11.7L3.5 5.5Z"
        fill={`url(#${id})`}
      />
      <path
        d="M14 5.5L16.4 10.8L14 14.2L11.6 10.8L14 5.5Z"
        fill="#19D49A"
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
        <span className={`font-semibold tracking-tight text-white ${textSize}`}>
          Versal
        </span>
      )}
    </span>
  );

  if (href) {
    return (
      <Link href={href} className="inline-flex items-center focus-visible:outline-electric">
        {content}
      </Link>
    );
  }

  return content;
}
