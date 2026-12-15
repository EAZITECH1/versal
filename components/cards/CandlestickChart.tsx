"use client";

import * as React from "react";
import { RefreshCw } from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { cn, formatUsd } from "@/lib/utils";
import type { Candle } from "@/lib/types";

export type Timeframe = "15M" | "1H" | "4H" | "1D";

export interface CandlestickChartProps {
  token?: string;
  pool?: string;
  symbolLabel?: string;
  entryPrice?: number;
  targetPrice?: number;
  stopPrice?: number;
}

export function CandlestickChart({
  token = "JUP",
  pool,
  symbolLabel,
  entryPrice,
  targetPrice,
  stopPrice,
}: CandlestickChartProps) {
  const { theme } = useTheme();
  const [timeframe, setTimeframe] = React.useState<Timeframe>("1H");
  const [loading, setLoading] = React.useState(true);
  const [noData, setNoData] = React.useState(false);
  const [latestClose, setLatestClose] = React.useState<number | null>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const chartInstanceRef = React.useRef<{ remove: () => void } | null>(null);

  const renderChart = React.useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;

    setLoading(true);
    let candles: Candle[] = [];
    try {
      const qs = new URLSearchParams({ tf: timeframe });
      if (pool) qs.set("pool", pool);
      else qs.set("token", token);
      const res = await fetch(`/api/v1/market/candles?${qs}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        candles = json.candles || [];
      }
    } catch {
      candles = [];
    }

    setLoading(false);
    setNoData(candles.length === 0);
    setLatestClose(candles.length > 0 ? candles[candles.length - 1].close : null);

    if (chartInstanceRef.current) {
      chartInstanceRef.current.remove();
      chartInstanceRef.current = null;
    }

    if (candles.length === 0 || !containerRef.current) return;

    const lc = await import("lightweight-charts");
    if (!containerRef.current) return;

    const lastPrice = candles[candles.length - 1].close;
    const precision = lastPrice < 0.0001 ? 8 : lastPrice < 0.01 ? 6 : lastPrice < 10 ? 4 : 2;
    const minMove = Math.pow(10, -precision);

    const isLight = theme === "light";
    const chart = lc.createChart(containerRef.current, {
      width: containerRef.current.clientWidth || 600,
      height: 320,
      layout: {
        background: { type: lc.ColorType.Solid, color: "transparent" },
        textColor: isLight ? "rgba(15,23,42,0.68)" : "rgba(244,245,247,0.48)",
        fontFamily: "var(--font-geist-mono), ui-monospace, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isLight ? "rgba(15,23,42,0.06)" : "rgba(255,255,255,0.04)" },
        horzLines: { color: isLight ? "rgba(15,23,42,0.06)" : "rgba(255,255,255,0.04)" },
      },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, rightOffset: 6 },
      crosshair: {
        vertLine: { color: "rgba(37,99,235,0.45)", width: 1, style: 2 },
        horzLine: { color: "rgba(37,99,235,0.45)", width: 1, style: 2 },
      },
    });

    const series = chart.addSeries(lc.CandlestickSeries, {
      upColor: "#10B981",
      downColor: "#F43F5E",
      borderUpColor: "#10B981",
      borderDownColor: "#F43F5E",
      wickUpColor: "#10B981",
      wickDownColor: "#F43F5E",
      priceFormat: { type: "price", precision, minMove },
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    series.setData(candles as any);

    if (entryPrice && entryPrice > 0) {
      series.createPriceLine({
        price: entryPrice,
        color: "#60A5FA",
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: "Entry",
      });
    }
    if (targetPrice && targetPrice > 0) {
      series.createPriceLine({
        price: targetPrice,
        color: "#10B981",
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: "Target",
      });
    }
    if (stopPrice && stopPrice > 0) {
      series.createPriceLine({
        price: stopPrice,
        color: "#F43F5E",
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: "Stop",
      });
    }

    chart.timeScale().fitContent();
    chartInstanceRef.current = chart;

    const observer = new ResizeObserver(() => {
      if (containerRef.current && chartInstanceRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth || 600 });
      }
    });
    observer.observe(containerRef.current);

    return () => observer.disconnect();
  }, [token, pool, timeframe, entryPrice, targetPrice, stopPrice, theme]);

  React.useEffect(() => {
    let cleanup: (() => void) | undefined;
    renderChart().then((c) => {
      cleanup = c;
    });
    return () => {
      cleanup?.();
      if (chartInstanceRef.current) {
        chartInstanceRef.current.remove();
        chartInstanceRef.current = null;
      }
    };
  }, [renderChart]);

  return (
    <div className="terminal-panel overflow-hidden">
      <div className="px-4 py-3 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-white/[0.015]">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-semibold text-white uppercase tracking-wider">
            {symbolLabel || token} Pool OHLCV
          </span>
          {latestClose !== null && (
            <span className="rounded border border-white/10 bg-[#090B0F] px-2 py-0.5 text-xs font-mono font-medium text-white num">
              {formatUsd(latestClose)}
            </span>
          )}
          <span className="font-mono text-[10px] text-fg-3">Data by Coingecko API</span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#090B0F] p-0.5">
            {(["15M", "1H", "4H", "1D"] as Timeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={cn(
                  "rounded-md px-2.5 py-1 font-mono text-[10.5px] font-semibold transition-colors cursor-pointer",
                  timeframe === tf
                    ? "bg-[#F4F5F7] text-[#090A0D]"
                    : "text-fg-2 hover:text-white"
                )}
              >
                {tf}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => renderChart()}
            aria-label="Refresh candles"
            className="glass-pill inline-flex size-7 items-center justify-center rounded-lg text-fg-2 hover:text-white cursor-pointer"
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      <div className="relative min-h-[320px] w-full p-2 overflow-hidden">
        {loading && (
          <div className="absolute inset-0 p-4 flex flex-col justify-between">
            <div className="skeleton h-4 w-36 rounded" />
            <div className="skeleton h-52 w-full rounded-lg" />
            <div className="skeleton h-3 w-48 rounded" />
          </div>
        )}
        {!loading && noData && (
          <div className="absolute inset-0 flex items-center justify-center font-mono text-xs text-fg-3 px-4 text-center">
            OHLCV candles unavailable for this pool right now.
          </div>
        )}
        <div ref={containerRef} className="w-full overflow-hidden" />
      </div>
    </div>
  );
}
