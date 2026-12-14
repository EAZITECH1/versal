"use client";

import * as React from "react";
import { RefreshCw } from "lucide-react";
import { GlassCard } from "@/components/GlassCard";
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

    const chart = lc.createChart(containerRef.current, {
      width: containerRef.current.clientWidth || 600,
      height: 320,
      layout: {
        background: { type: lc.ColorType.Solid, color: "transparent" },
        textColor: "rgba(255,255,255,0.45)",
        fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)" },
        horzLines: { color: "rgba(255,255,255,0.04)" },
      },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, rightOffset: 6 },
      crosshair: {
        vertLine: { color: "rgba(47,107,255,0.35)", width: 1, style: 2 },
        horzLine: { color: "rgba(47,107,255,0.35)", width: 1, style: 2 },
      },
    });

    const series = chart.addSeries(lc.CandlestickSeries, {
      upColor: "#19D49A",
      downColor: "#FF4D5E",
      borderUpColor: "#19D49A",
      borderDownColor: "#FF4D5E",
      wickUpColor: "#19D49A",
      wickDownColor: "#FF4D5E",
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
        color: "#19D49A",
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: "Target",
      });
    }
    if (stopPrice && stopPrice > 0) {
      series.createPriceLine({
        price: stopPrice,
        color: "#FF4D5E",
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
  }, [token, pool, timeframe, entryPrice, targetPrice, stopPrice]);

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
    <GlassCard className="p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="text-sm font-semibold text-white">
            {symbolLabel || token} Pool OHLCV
          </span>
          {latestClose !== null && (
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium text-white num">
              {formatUsd(latestClose)}
            </span>
          )}
          <span className="text-[10px] text-fg-3">Data by Coingecko API</span>
        </div>

        <div className="flex items-center gap-1.5">
          {(["15M", "1H", "4H", "1D"] as Timeframe[]).map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setTimeframe(tf)}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                timeframe === tf
                  ? "bg-electric text-white"
                  : "bg-white/[0.05] text-fg-2 hover:text-white"
              )}
            >
              {tf}
            </button>
          ))}
          <button
            type="button"
            onClick={() => renderChart()}
            aria-label="Refresh candles"
            className="glass-pill inline-flex size-7 items-center justify-center rounded-full text-fg-2 hover:text-white cursor-pointer"
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      <div className="relative min-h-[320px] w-full">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-fg-2">
            Loading CoinGecko OHLCV candles…
          </div>
        )}
        {!loading && noData && (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-fg-3">
            OHLCV candles unavailable for this pool right now.
          </div>
        )}
        <div ref={containerRef} className="w-full" />
      </div>
    </GlassCard>
  );
}
