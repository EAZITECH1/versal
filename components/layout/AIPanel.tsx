"use client";

import * as React from "react";
import { RotateCcw, X, ArrowUpRight } from "lucide-react";
import type { ChatMessage } from "@/lib/types";
import { askAssistant } from "@/lib/ai";
import { cn } from "@/lib/utils";
import { LogoMark } from "@/components/Logo";

export interface AIPanelProps {
  onClose?: () => void;
  className?: string;
}

const SUGGESTIONS = [
  "Check JUP liquidity & risks",
  "Recent Mem0 flags?",
  "Summarize arbiter verdicts",
];

function parseInlineFormatting(str: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(str)) !== null) {
    if (match.index > lastIdx) {
      parts.push(str.substring(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={`c-${match.index}`}
          className="rounded bg-white/[0.08] px-1 py-0.5 font-mono text-[11px] text-mint break-all"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={`b-${match.index}`} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={`em-${match.index}`} className="text-white/80 italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < str.length) {
    parts.push(str.substring(lastIdx));
  }

  return parts.length > 0 ? parts : [str];
}

function FormattedMessage({ content }: { content: string }) {
  if (!content) return null;

  const lines = content.split("\n");
  const nodes: React.ReactNode[] = [];
  let currentList: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeLines: string[] = [];

  const flushList = () => {
    if (currentList.length > 0) {
      nodes.push(
        <ul key={`ul-${nodes.length}`} className="my-2 space-y-1.5 pl-0.5 min-w-0 max-w-full">
          {currentList}
        </ul>
      );
      currentList = [];
    }
  };

  const flushCode = () => {
    if (codeLines.length > 0) {
      nodes.push(
        <pre
          key={`pre-${nodes.length}`}
          className="my-2 rounded-lg bg-[#08090B] border border-white/[0.08] p-2.5 text-[10.5px] font-mono text-white/90 overflow-x-auto max-w-full whitespace-pre-wrap break-all"
        >
          {codeLines.join("\n")}
        </pre>
      );
      codeLines = [];
    }
  };

  lines.forEach((line, lineIdx) => {
    const trimmed = line.trim();

    if (trimmed.startsWith("```")) {
      flushList();
      if (inCodeBlock) {
        flushCode();
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      return;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      return;
    }

    if (!trimmed) {
      flushList();
      return;
    }

    const headerMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headerMatch) {
      flushList();
      nodes.push(
        <div
          key={`h-${lineIdx}`}
          className="mt-2.5 mb-1 text-[12.5px] font-semibold text-white tracking-wide break-words [overflow-wrap:anywhere]"
        >
          {parseInlineFormatting(headerMatch[2])}
        </div>
      );
      return;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      currentList.push(
        <li
          key={`li-${lineIdx}`}
          className="flex items-start gap-2 text-white/90 min-w-0 max-w-full"
        >
          <span className="text-mint shrink-0 leading-[18px] font-mono text-[10px] select-none">—</span>
          <span className="flex-1 min-w-0 leading-relaxed break-words [overflow-wrap:anywhere]">
            {parseInlineFormatting(bulletMatch[1])}
          </span>
        </li>
      );
      return;
    }

    const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
    if (numMatch) {
      currentList.push(
        <li
          key={`oli-${lineIdx}`}
          className="flex items-start gap-2 text-white/90 min-w-0 max-w-full"
        >
          <span className="text-mint shrink-0 leading-[18px] font-mono text-[10px] select-none num">
            {numMatch[1]}
          </span>
          <span className="flex-1 min-w-0 leading-relaxed break-words [overflow-wrap:anywhere]">
            {parseInlineFormatting(numMatch[2])}
          </span>
        </li>
      );
      return;
    }

    flushList();
    nodes.push(
      <p key={`p-${lineIdx}`} className="leading-relaxed break-words [overflow-wrap:anywhere]">
        {parseInlineFormatting(trimmed)}
      </p>
    );
  });

  flushCode();
  flushList();
  return <div className="space-y-2 min-w-0 max-w-full break-words [overflow-wrap:anywhere]">{nodes}</div>;
}

export function AIPanel({ onClose, className }: AIPanelProps) {
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!promptText) setInput("");
    setLoading(true);

    try {
      const reply = await askAssistant(text);
      setMessages((prev) => [...prev, reply]);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setMessages([]);
    setInput("");
  };

  return (
    <aside
      aria-label="Versal AI Partner"
      className={cn(
        "relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#0B0C10] p-5",
        className
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
        <div className="flex items-center gap-2.5">
          <LogoMark size={24} id="aiPanelLogoMark" />
          <div>
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
              Versal AI
            </div>
            <div className="font-mono text-[10px] text-fg-3">
              CoinGecko + Mem0 grounded
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset conversation"
            className="glass-pill inline-flex size-7 items-center justify-center rounded-lg text-fg-2 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="size-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI panel"
              className="glass-pill inline-flex size-7 items-center justify-center rounded-lg text-fg-2 hover:text-white transition-colors cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Feed */}
      <div
        ref={scrollRef}
        className="scroll-panel my-4 flex-1 overflow-y-auto overflow-x-hidden min-w-0 pr-1 space-y-4"
      >
        <div className="space-y-1">
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-3">
            [ INTELLIGENCE FEED ]
          </div>
          <h2 className="text-[20px] leading-[1.2] font-medium tracking-tight text-white">
            Grounded in{" "}
            <span className="text-fg-2">Real Receipts.</span>
          </h2>
        </div>

        {messages.length === 0 ? (
          <div className="rounded-xl border border-white/[0.07] bg-[#111318] p-3.5 text-xs leading-relaxed text-fg-2 break-words">
            Ask about any Solana token, recent policy VETO, or Mem0 risk lesson. Every response cites live CoinGecko snapshots and signed arbiter receipts—never overrides policy.
          </div>
        ) : (
          <div className="space-y-3 min-w-0 max-w-full">
            {messages.map((m) => (
              <div
                key={m.id}
                className={cn(
                  "rounded-xl p-3 text-xs leading-relaxed min-w-0 max-w-full overflow-hidden break-words [overflow-wrap:anywhere]",
                  m.role === "user"
                    ? "ml-6 bg-[#181B22] text-white border border-white/10"
                    : "mr-1 bg-[#111318] text-white/90 border border-white/[0.07]"
                )}
              >
                {m.role === "user" ? (
                  <div className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{m.content}</div>
                ) : (
                  <FormattedMessage content={m.content} />
                )}

                {m.citations && m.citations.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/[0.07] pt-2 min-w-0">
                    {m.citations.map((c) => (
                      <span
                        key={c}
                        className="inline-flex items-center rounded border border-sky-400/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[9.5px] text-sky-300 num max-w-full break-all"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="rounded-xl border border-white/[0.07] bg-[#111318] p-3 text-xs text-fg-2 flex items-center gap-2 font-mono">
                <RotateCcw className="size-3.5 text-mint animate-spin" />
                <span>Checking CoinGecko &amp; Mem0…</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Prompt Dock */}
      <div className="space-y-2.5 pt-3 border-t border-white/[0.07] min-w-0 max-w-full">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar min-w-0 max-w-full">
          {SUGGESTIONS.map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => handleSend(label)}
              className="glass-pill shrink-0 inline-flex items-center rounded-md px-2.5 py-1 font-mono text-[10.5px] text-fg-2 hover:text-white hover:bg-white/[0.06] cursor-pointer"
            >
              <span>{label}</span>
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-1.5 rounded-xl p-1 pl-3 border border-white/[0.1] bg-[#111318] focus-within:border-electric-hi/70 transition-colors"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Versal AI..."
            aria-label="Ask Versal AI"
            className="flex-1 bg-transparent text-xs text-white placeholder:text-fg-3 outline-none min-w-0"
          />
          <button
            type="submit"
            disabled={loading}
            aria-label="Send message"
            className="btn-machined inline-flex size-7 shrink-0 items-center justify-center rounded-lg cursor-pointer disabled:opacity-50"
          >
            <ArrowUpRight className="size-3.5" strokeWidth={2} />
          </button>
        </form>
      </div>
    </aside>
  );
}
