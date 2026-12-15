"use client";

import * as React from "react";
import {
  Check,
  ChevronDown,
  Copy,
  Loader2,
  Pencil,
  Search,
  X,
} from "lucide-react";
import type { Side, TokenSearchItem } from "@/lib/arbiter/types";
import { cn, formatPct, formatUsd, shortAddress } from "@/lib/utils";

const BENCHMARK_TOKENS = [
  { label: "JUP", value: "JUP" },
  { label: "BONK", value: "BONK" },
  { label: "WIF", value: "WIF" },
  { label: "SOL", value: "SOL" },
  { label: "TSLAx RWA", value: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB" },
];

const SOL_MINT = "So11111111111111111111111111111111111111112";

const USD_PRESETS = [
  { label: "$250", value: "250" },
  { label: "$1K", value: "1000" },
  { label: "$5K", value: "5000" },
  { label: "$25K", value: "25000" },
];

const SOL_PRESETS = [
  { label: "1 SOL", value: "1" },
  { label: "5 SOL", value: "5" },
  { label: "10 SOL", value: "10" },
  { label: "50 SOL", value: "50" },
];

export interface TokenSearchStripProps {
  token: string;
  onTokenChange: (nextToken: string) => void;
  hydratedPreview?: Partial<TokenSearchItem> | null;
  enableShortcut?: boolean;
  action?: React.ReactNode;
}

export interface TradeAmountCardProps {
  side: Side;
  onSideChange: (nextSide: Side) => void;
  sizeUsd: string;
  onSizeUsdChange: (nextSize: string) => void;
}

interface TokenTradeBarProps extends TokenSearchStripProps, TradeAmountCardProps {}

function formatAge(ageHours: number | null | undefined): string {
  if (ageHours === null || ageHours === undefined || !Number.isFinite(ageHours)) {
    return "LIVE";
  }
  if (ageHours < 1) return "<1h";
  if (ageHours < 48) return `${Math.round(ageHours)}h`;
  return `${Math.round(ageHours / 24)}d`;
}

function TokenAvatar({
  symbol,
  imageUrl,
  size = "md",
}: {
  symbol: string;
  imageUrl?: string | null;
  size?: "sm" | "md";
}) {
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  const boxClass =
    size === "sm"
      ? "size-8 rounded-lg text-[11px]"
      : "size-10 rounded-xl text-xs";

  const mono =
    (symbol || "SOL")
      .replace(/[^A-Za-z0-9]/g, "")
      .slice(0, 3)
      .toUpperCase() || "SOL";

  if (imageUrl && !imgFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageUrl}
        alt={symbol}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={cn(
          boxClass,
          "object-cover border border-white/[0.12] bg-[#141820] shrink-0"
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        boxClass,
        "bg-[#141820] border border-white/[0.12] flex items-center justify-center font-mono font-semibold text-white tracking-tight shrink-0 select-none"
      )}
    >
      {mono}
    </div>
  );
}

export function TokenSearchStrip({
  token,
  onTokenChange,
  hydratedPreview,
  enableShortcut = true,
  action,
}: TokenSearchStripProps) {
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const [dropdownOpen, setDropdownOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searching, setSearching] = React.useState(false);
  const [searchResults, setSearchResults] = React.useState<TokenSearchItem[]>([]);
  const [trendingResults, setTrendingResults] = React.useState<TokenSearchItem[]>([]);
  const [searchError, setSearchError] = React.useState<string | null>(null);

  const [selectedItem, setSelectedItem] = React.useState<TokenSearchItem | null>(null);
  const [hydrating, setHydrating] = React.useState(false);
  const [copiedMint, setCopiedMint] = React.useState(false);

  // Global Cmd/Ctrl + K shortcut to jump to token search
  React.useEffect(() => {
    if (!enableShortcut) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setDropdownOpen(true);
        requestAnimationFrame(() => searchInputRef.current?.focus());
      } else if (e.key === "Escape") {
        setDropdownOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enableShortcut]);

  // Close dropdown on click outside
  React.useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  // Prefetch trending Solana pools once on mount
  React.useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/tokens/search", { signal: controller.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.items && Array.isArray(d.items)) {
          setTrendingResults(d.items);
        }
      })
      .catch(() => null);
    return () => controller.abort();
  }, []);

  // Debounced live CoinGecko search when typing in search bar
  React.useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchError(null);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await fetch(
          `/api/v1/tokens/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal, cache: "no-store" }
        );
        const data = await res.json();
        if (!res.ok) {
          setSearchError(data.error || "CoinGecko search unavailable");
          setSearchResults([]);
        } else {
          setSearchResults(Array.isArray(data.items) ? data.items : []);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setSearchError("Could not search Solana pools");
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  // Auto-hydrate selected token metadata whenever `token` changes
  React.useEffect(() => {
    const current = token.trim();
    if (!current) return;

    const lower = current.toLowerCase();
    if (
      selectedItem &&
      (selectedItem.mint.toLowerCase() === lower ||
        selectedItem.symbol.toLowerCase() === lower)
    ) {
      return;
    }

    const fromTrending = trendingResults.find(
      (item) =>
        item.mint.toLowerCase() === lower || item.symbol.toLowerCase() === lower
    );
    if (fromTrending) {
      setSelectedItem(fromTrending);
      return;
    }

    const controller = new AbortController();
    setHydrating(true);
    fetch(`/api/v1/tokens/search?q=${encodeURIComponent(current)}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.items?.[0]) {
          setSelectedItem(d.items[0]);
        }
      })
      .catch(() => null)
      .finally(() => {
        if (!controller.signal.aborted) setHydrating(false);
      });

    return () => controller.abort();
  }, [token, selectedItem, trendingResults]);

  // Apply receipt hydration if a check returns richer/fresh data
  React.useEffect(() => {
    if (!hydratedPreview || !hydratedPreview.mint) return;
    setSelectedItem((prev) => {
      if (
        prev &&
        prev.mint !== hydratedPreview.mint &&
        token.trim().toLowerCase() !== hydratedPreview.mint?.toLowerCase() &&
        token.trim().toLowerCase() !== hydratedPreview.symbol?.toLowerCase()
      ) {
        return prev;
      }
      return {
        mint: hydratedPreview.mint || prev?.mint || token,
        symbol: hydratedPreview.symbol || prev?.symbol || token,
        quoteSymbol: hydratedPreview.quoteSymbol || prev?.quoteSymbol || "SOL",
        name: hydratedPreview.name || prev?.name || token,
        imageUrl: hydratedPreview.imageUrl ?? prev?.imageUrl ?? null,
        dex: hydratedPreview.dex || prev?.dex || "solana",
        poolAddress: hydratedPreview.poolAddress || prev?.poolAddress || "",
        priceUsd: hydratedPreview.priceUsd ?? prev?.priceUsd ?? null,
        reserveUsd: hydratedPreview.reserveUsd ?? prev?.reserveUsd ?? 0,
        volume24hUsd: hydratedPreview.volume24hUsd ?? prev?.volume24hUsd ?? 0,
        fdvUsd: hydratedPreview.fdvUsd ?? prev?.fdvUsd ?? null,
        marketCapUsd: hydratedPreview.marketCapUsd ?? prev?.marketCapUsd ?? null,
        priceChange24hPct:
          hydratedPreview.priceChange24hPct ?? prev?.priceChange24hPct ?? null,
        createdAt: hydratedPreview.createdAt ?? prev?.createdAt ?? null,
        ageHours: hydratedPreview.ageHours ?? prev?.ageHours ?? null,
      };
    });
  }, [hydratedPreview, token]);

  const handleSelectItem = (item: TokenSearchItem) => {
    setSelectedItem(item);
    onTokenChange(item.mint);
    setSearchQuery("");
    setDropdownOpen(false);
  };

  const handleBenchmarkPick = (val: string) => {
    const lower = val.toLowerCase();
    const cached = [...searchResults, ...trendingResults].find(
      (i) => i.mint.toLowerCase() === lower || i.symbol.toLowerCase() === lower
    );
    if (cached) {
      setSelectedItem(cached);
    }
    onTokenChange(val);
    setSearchQuery("");
    setDropdownOpen(false);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const first = searchQuery.trim() ? searchResults[0] : trendingResults[0];
      if (first) {
        handleSelectItem(first);
      } else if (searchQuery.trim()) {
        onTokenChange(searchQuery.trim());
        setDropdownOpen(false);
      }
    }
  };

  const activeList = searchQuery.trim() ? searchResults : trendingResults;
  const displayMint = selectedItem?.mint || token.trim();
  const displaySymbol = (
    selectedItem?.symbol ||
    (token.trim().length > 12 ? shortAddress(token.trim(), 4, 3) : token.trim()) ||
    "SOL"
  ).toUpperCase();
  const displayQuote = (selectedItem?.quoteSymbol || "SOL").toUpperCase();

  const handleCopyMint = async () => {
    if (!displayMint) return;
    try {
      await navigator.clipboard.writeText(displayMint);
      setCopiedMint(true);
      setTimeout(() => setCopiedMint(false), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const volOrFdvLabel =
    selectedItem && selectedItem.volume24hUsd > 0 ? "24h Vol" : "FDV";
  const volOrFdvVal = selectedItem
    ? selectedItem.volume24hUsd > 0
      ? selectedItem.volume24hUsd
      : selectedItem.fdvUsd
    : null;
  const changePct = selectedItem?.priceChange24hPct ?? null;

  return (
    <div ref={wrapperRef} className="space-y-3 min-w-0">
      {/* 1. Top Command Search Bar + Live CoinGecko Dropdown */}
      <div className="relative">
        <div
          className={cn(
            "h-11 rounded-xl border bg-[#090B0F] px-3.5 flex items-center gap-2.5 transition-colors",
            dropdownOpen
              ? "border-white/25"
              : "border-white/[0.1] hover:border-white/[0.18]"
          )}
        >
          <Search className="size-4 text-fg-3 shrink-0" strokeWidth={1.75} />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (!dropdownOpen) setDropdownOpen(true);
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search any Solana token, symbol, or mint address..."
            aria-label="Search Solana tokens, contracts, or mints"
            className="w-full min-w-0 bg-transparent text-xs sm:text-sm text-white placeholder:text-fg-3 outline-none font-sans"
          />

          {searching && (
            <Loader2 className="size-3.5 text-fg-2 animate-spin shrink-0" />
          )}

          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                searchInputRef.current?.focus();
              }}
              aria-label="Clear token search"
              className="text-fg-3 hover:text-white p-0.5 cursor-pointer shrink-0"
            >
              <X className="size-3.5" />
            </button>
          )}

          {enableShortcut && (
            <button
              type="button"
              onClick={() => {
                setDropdownOpen(true);
                searchInputRef.current?.focus();
              }}
              className="hidden sm:inline-flex items-center rounded-md border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10.5px] text-fg-2 shrink-0 cursor-pointer hover:text-white"
            >
              ⌘K
            </button>
          )}
        </div>

        {/* Live Dropdown Results */}
        {dropdownOpen && (
          <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 rounded-xl border border-white/[0.14] bg-[#0D1015] shadow-2xl overflow-hidden">
            {/* Benchmark Quick-Access Strip */}
            <div className="px-3.5 py-2.5 border-b border-white/[0.07] bg-white/[0.015] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-wider text-fg-3 mr-1">
                  QUICK:
                </span>
                {BENCHMARK_TOKENS.map((bt) => (
                  <button
                    key={bt.label}
                    type="button"
                    onClick={() => handleBenchmarkPick(bt.value)}
                    className={cn(
                      "rounded-md px-2 py-0.5 font-mono text-[10.5px] border transition-colors cursor-pointer",
                      token.trim().toLowerCase() === bt.value.toLowerCase()
                        ? "bg-[#F4F5F7] text-[#090A0D] border-white font-semibold"
                        : "bg-[#090B0F] border-white/[0.08] text-fg-2 hover:text-white"
                    )}
                  >
                    {bt.label}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-fg-3">
                {searchQuery.trim()
                  ? "LIVE COINGECKO MATCHES"
                  : "TRENDING ON SOLANA (COINGECKO)"}
              </span>
            </div>

            {/* Results List */}
            <div className="max-h-[290px] overflow-y-auto divide-y divide-white/[0.05]">
              {searchError && (
                <div className="px-4 py-3 font-mono text-xs text-rose-300">
                  {searchError}
                </div>
              )}

              {!searchError && searching && activeList.length === 0 && (
                <div className="px-4 py-4 font-mono text-xs text-fg-3 flex items-center gap-2">
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Querying CoinGecko Solana pools...</span>
                </div>
              )}

              {!searchError && !searching && activeList.length === 0 && (
                <div className="px-4 py-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="font-mono text-xs text-fg-3">
                    {searchQuery.trim()
                      ? `No indexed pool for "${searchQuery.trim()}". Press Enter to check directly.`
                      : "Loading trending Solana pools..."}
                  </span>
                  {searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        onTokenChange(searchQuery.trim());
                        setDropdownOpen(false);
                      }}
                      className="rounded-md border border-white/[0.12] bg-white/[0.06] px-2.5 py-1 font-mono text-[11px] text-white hover:bg-white/[0.12] cursor-pointer"
                    >
                      Use Query
                    </button>
                  )}
                </div>
              )}

              {activeList.map((item) => (
                <button
                  key={`${item.mint}:${item.poolAddress}`}
                  type="button"
                  onClick={() => handleSelectItem(item)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.04] transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TokenAvatar
                      symbol={item.symbol}
                      imageUrl={item.imageUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-xs text-white tracking-tight truncate">
                          ${item.symbol.toUpperCase()} / {item.quoteSymbol.toUpperCase()}
                        </span>
                        <span className="rounded px-1.5 py-0.5 font-mono text-[9.5px] uppercase border border-white/[0.08] bg-white/[0.03] text-fg-3">
                          {item.dex}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[10.5px] text-fg-3 mt-0.5">
                        <span className="text-emerald-400 num shrink-0">
                          {formatAge(item.ageHours)}
                        </span>
                        <span className="truncate max-w-[120px] sm:max-w-[180px] text-fg-2">
                          {item.name}
                        </span>
                        <span className="hidden sm:inline shrink-0">
                          {shortAddress(item.mint, 4, 4)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 font-mono">
                    <div className="text-xs font-medium text-white num">
                      {formatUsd(item.priceUsd)}
                    </div>
                    <div className="text-[10.5px] text-fg-3 num">
                      Liq {formatUsd(item.reserveUsd, { compact: true })}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2. Token Identity + Live CoinGecko Telemetry Strip */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0B0D11] overflow-hidden">
        <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
          {/* Left: Token Avatar + $SYMBOL / QUOTE + Age + Mint Copy */}
          <div className="flex items-center gap-3 min-w-0">
            <TokenAvatar
              symbol={displaySymbol}
              imageUrl={selectedItem?.imageUrl}
              size="md"
            />
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => {
                  setDropdownOpen((o) => !o);
                  requestAnimationFrame(() => searchInputRef.current?.focus());
                }}
                className="group inline-flex items-center gap-1.5 text-left cursor-pointer max-w-full"
                title="Switch Solana token"
              >
                <span className="text-[15px] sm:text-base font-semibold tracking-tight text-white group-hover:text-mint transition-colors truncate">
                  ${displaySymbol}{" "}
                  <span className="text-fg-3 font-normal">/ {displayQuote}</span>
                </span>
                <ChevronDown
                  className={cn(
                    "size-3.5 text-fg-2 transition-transform shrink-0",
                    dropdownOpen && "rotate-180 text-white"
                  )}
                />
              </button>

              <div className="flex items-center gap-2 mt-0.5 font-mono text-[11px]">
                <span className="text-emerald-400 font-medium num shrink-0">
                  {formatAge(selectedItem?.ageHours)}
                </span>
                <span className="text-fg-3 truncate">
                  {shortAddress(displayMint, 4, 4)}
                </span>
                {displayMint && (
                  <button
                    type="button"
                    onClick={handleCopyMint}
                    aria-label="Copy token mint address"
                    title={copiedMint ? "Copied" : "Copy mint or ticker"}
                    className="inline-flex items-center gap-1 text-fg-3 hover:text-white transition-colors cursor-pointer shrink-0"
                  >
                    {copiedMint ? (
                      <Check className="size-3 text-emerald-400" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right: 4 Live CoinGecko Telemetry Columns */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-2 w-full sm:w-auto shrink-0">
            <div>
              <div className="font-sans text-[10.5px] text-fg-3 whitespace-nowrap">
                Price
              </div>
              {hydrating && !selectedItem ? (
                <div className="skeleton h-4 w-12 rounded mt-1" />
              ) : (
                <div className="font-mono text-xs sm:text-[13px] font-semibold text-white num mt-0.5 whitespace-nowrap">
                  {formatUsd(selectedItem?.priceUsd)}
                </div>
              )}
            </div>

            <div>
              <div className="font-sans text-[10.5px] text-fg-3 whitespace-nowrap">
                Liquidity
              </div>
              {hydrating && !selectedItem ? (
                <div className="skeleton h-4 w-12 rounded mt-1" />
              ) : (
                <div className="font-mono text-xs sm:text-[13px] font-semibold text-white num mt-0.5 whitespace-nowrap">
                  {selectedItem?.reserveUsd
                    ? formatUsd(selectedItem.reserveUsd, { compact: true })
                    : "—"}
                </div>
              )}
            </div>

            <div>
              <div className="font-sans text-[10.5px] text-fg-3 whitespace-nowrap">
                {volOrFdvLabel}
              </div>
              {hydrating && !selectedItem ? (
                <div className="skeleton h-4 w-12 rounded mt-1" />
              ) : (
                <div className="font-mono text-xs sm:text-[13px] font-semibold text-white num mt-0.5 whitespace-nowrap">
                  {formatUsd(volOrFdvVal, { compact: true })}
                </div>
              )}
            </div>

            <div>
              <div className="font-sans text-[10.5px] text-fg-3 whitespace-nowrap">
                24h
              </div>
              {hydrating && !selectedItem ? (
                <div className="skeleton h-4 w-12 rounded mt-1" />
              ) : (
                <div
                  className={cn(
                    "font-mono text-xs sm:text-[13px] font-semibold num mt-0.5 whitespace-nowrap",
                    changePct === null
                      ? "text-fg-2"
                      : changePct >= 0
                      ? "text-emerald-400"
                      : "text-rose-400"
                  )}
                >
                  {formatPct(changePct)}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Slim Metadata & Optional Action Footer */}
        <div className="px-4 py-2 border-t border-white/[0.06] bg-white/[0.012] flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-fg-3">
            {selectedItem?.dex
              ? `DEX: ${selectedItem.dex} · COINGECKO PRO`
              : "LIVE COINGECKO PRO"}
          </span>
          {action}
        </div>
      </div>
    </div>
  );
}

export function TradeAmountCard({
  side,
  onSideChange,
  sizeUsd,
  onSizeUsdChange,
}: TradeAmountCardProps) {
  const amountInputRef = React.useRef<HTMLInputElement>(null);
  const [unit, setUnit] = React.useState<"usd" | "sol">("usd");
  const [solPriceUsd, setSolPriceUsd] = React.useState<number | null>(null);
  const [solInput, setSolInput] = React.useState("1");

  React.useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/v1/tokens/search?q=${SOL_MINT}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const price = Number(d?.items?.[0]?.priceUsd);
        if (Number.isFinite(price) && price > 0) {
          setSolPriceUsd(price);
        }
      })
      .catch(() => null);
    return () => controller.abort();
  }, []);

  const formatSolDisplay = (val: number) => {
    const fixed = val < 1 ? val.toFixed(3) : val.toFixed(2);
    return fixed.replace(/\.?0+$/, "") || "0";
  };

  const handleUnitSwitch = (next: "usd" | "sol") => {
    if (next === unit) return;
    if (next === "sol") {
      if (!solPriceUsd || solPriceUsd <= 0) return;
      const converted = (Number(sizeUsd) || 1000) / solPriceUsd;
      setSolInput(formatSolDisplay(converted));
      setUnit("sol");
    } else {
      setUnit("usd");
    }
  };

  const handleInputChange = (val: string) => {
    if (unit === "usd") {
      onSizeUsdChange(val);
    } else {
      setSolInput(val);
      const parsed = Number(val);
      if (solPriceUsd && Number.isFinite(parsed) && parsed > 0) {
        onSizeUsdChange(String(Number((parsed * solPriceUsd).toFixed(2))));
      }
    }
  };

  const handlePresetClick = (presetVal: string) => {
    if (unit === "usd") {
      onSizeUsdChange(presetVal);
    } else {
      setSolInput(presetVal);
      const parsed = Number(presetVal);
      if (solPriceUsd && Number.isFinite(parsed) && parsed > 0) {
        onSizeUsdChange(String(Number((parsed * solPriceUsd).toFixed(2))));
      }
    }
  };

  const presets = unit === "usd" ? USD_PRESETS : SOL_PRESETS;
  const activeValue = unit === "usd" ? sizeUsd : solInput;
  const usdNum = Number(sizeUsd) || 0;
  const equivLabel =
    solPriceUsd && solPriceUsd > 0
      ? unit === "sol"
        ? `≈ ${formatUsd(usdNum)}`
        : `≈ ${formatSolDisplay(usdNum / solPriceUsd)} SOL`
      : null;

  return (
    <div className="space-y-2.5 min-w-0">
      {/* Segmented Buy / Sell Selector (full-width balanced tabs) */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#08090B] p-1">
        {(["buy", "sell"] as const).map((s) => {
          const isActive = side === s;
          return (
            <button
              key={s}
              type="button"
              onClick={() => onSideChange(s)}
              className={cn(
                "rounded-lg py-2 text-xs font-semibold capitalize tracking-wide transition-colors cursor-pointer border",
                isActive
                  ? s === "buy"
                    ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                    : "bg-rose-500/15 border-rose-400/35 text-rose-300"
                  : "border-transparent text-fg-2 hover:text-white hover:bg-white/[0.03]"
              )}
            >
              {s === "buy" ? "Buy" : "Sell"}
            </button>
          );
        })}
      </div>

      {/* Clear Amount Input Box with Live USD / SOL Toggle & Quick-Amount Bar */}
      <div className="rounded-xl border border-white/[0.1] bg-[#090B0F] overflow-hidden focus-within:border-white/25 transition-colors">
        <div className="px-3.5 py-2.5 flex items-center gap-2.5 sm:gap-3 min-w-0">
          <label
            htmlFor="arbiter-trade-amount"
            className="text-xs font-medium text-fg-2 shrink-0 cursor-pointer"
          >
            Amount
          </label>
          <span className="h-4 w-px bg-white/[0.1] shrink-0" aria-hidden="true" />
          <input
            id="arbiter-trade-amount"
            ref={amountInputRef}
            type="number"
            min={unit === "usd" ? 1 : 0.01}
            step="any"
            inputMode="decimal"
            value={activeValue}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder={unit === "usd" ? "1000" : "5"}
            className="flex-1 min-w-0 bg-transparent text-base sm:text-lg font-mono font-semibold text-white placeholder:text-fg-3 outline-none num [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />

          {equivLabel && (
            <span className="hidden sm:inline font-mono text-[11px] text-fg-3 num whitespace-nowrap shrink-0">
              {equivLabel}
            </span>
          )}

          {/* 1-Click Live USD / SOL Segmented Toggle */}
          <div
            role="group"
            aria-label="Trade size currency"
            className="inline-flex items-center rounded-lg border border-white/[0.1] bg-[#08090B] p-0.5 shrink-0 font-mono text-[11px]"
          >
            <button
              type="button"
              onClick={() => handleUnitSwitch("usd")}
              className={cn(
                "rounded-md px-2 py-1 transition-colors cursor-pointer border",
                unit === "usd"
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/35 font-semibold"
                  : "border-transparent text-fg-2 hover:text-white"
              )}
            >
              USD
            </button>
            <button
              type="button"
              disabled={!solPriceUsd}
              onClick={() => handleUnitSwitch("sol")}
              title={
                solPriceUsd
                  ? `SOL ≈ ${formatUsd(solPriceUsd)} via CoinGecko`
                  : "Loading live SOL price..."
              }
              className={cn(
                "rounded-md px-2 py-1 transition-colors border disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed",
                unit === "sol"
                  ? "bg-mint/20 text-mint border-mint/40 font-semibold"
                  : "border-transparent text-fg-2 hover:text-white"
              )}
            >
              SOL
            </button>
          </div>
        </div>

        {unit === "sol" && equivLabel && (
          <div className="sm:hidden px-3.5 pb-2 -mt-1 font-mono text-[10.5px] text-fg-3 num">
            {equivLabel} {solPriceUsd ? `(@ ${formatUsd(solPriceUsd)}/SOL)` : ""}
          </div>
        )}

        <div className="grid grid-cols-5 border-t border-white/[0.08] divide-x divide-white/[0.08] bg-white/[0.015]">
          {presets.map((preset) => (
            <button
              key={preset.value}
              type="button"
              onClick={() => handlePresetClick(preset.value)}
              className={cn(
                "py-2 font-mono text-[11px] sm:text-xs font-medium transition-colors cursor-pointer num",
                activeValue === preset.value
                  ? "bg-white/[0.08] text-white font-semibold"
                  : "text-fg-2 hover:text-white hover:bg-white/[0.04]"
              )}
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              amountInputRef.current?.focus();
              amountInputRef.current?.select();
            }}
            aria-label="Edit custom trade amount"
            title="Edit custom amount"
            className="py-2 inline-flex items-center justify-center text-fg-2 hover:text-white hover:bg-white/[0.04] transition-colors cursor-pointer"
          >
            <Pencil className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function TokenTradeBar({
  token,
  onTokenChange,
  side,
  onSideChange,
  sizeUsd,
  onSizeUsdChange,
  hydratedPreview,
  enableShortcut = true,
  action,
}: TokenTradeBarProps) {
  return (
    <div className="space-y-3 min-w-0">
      <TokenSearchStrip
        token={token}
        onTokenChange={onTokenChange}
        hydratedPreview={hydratedPreview}
        enableShortcut={enableShortcut}
        action={action}
      />
      <TradeAmountCard
        side={side}
        onSideChange={onSideChange}
        sizeUsd={sizeUsd}
        onSizeUsdChange={onSizeUsdChange}
      />
    </div>
  );
}
