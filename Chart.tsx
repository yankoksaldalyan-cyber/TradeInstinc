import { useEffect, useRef } from "react";
import { CandlestickSeries, ColorType, createChart, CrosshairMode, type IChartApi, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import type { Candle } from "./types";

export default function Chart({ candles, loading }: { candles: Candle[]; loading: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);

  useEffect(() => {
    if (!host.current) return;
    const chart = createChart(host.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "#0b111b" }, textColor: "#8492a6", fontFamily: "Inter, system-ui, sans-serif", fontSize: 11 },
      grid: { vertLines: { color: "#172231" }, horzLines: { color: "#172231" } },
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: "#71839a", labelBackgroundColor: "#26364a" }, horzLine: { color: "#71839a", labelBackgroundColor: "#26364a" } },
      rightPriceScale: { borderColor: "#1b293a" },
      timeScale: { borderColor: "#1b293a", timeVisible: true, secondsVisible: false },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true }
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#22c995", downColor: "#f05e69", borderUpColor: "#22c995",
      borderDownColor: "#f05e69", wickUpColor: "#22c995", wickDownColor: "#f05e69"
    });
    chartRef.current = chart;
    seriesRef.current = series;
    const observer = new ResizeObserver(() => chart.applyOptions({}));
    observer.observe(host.current);
    return () => {
      observer.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!seriesRef.current || !chartRef.current) return;
    const data = candles.map(c => ({
      time: c.time as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close
    }));
    seriesRef.current.setData(data);
    if (data.length) chartRef.current.timeScale().fitContent();
  }, [candles]);

  return <div className="chart-wrap">
    <div className="chart-host" ref={host} />
    {loading && <div className="chart-loading">Loading market history…</div>}
    {!loading && candles.length === 0 && <div className="chart-empty">No candle data returned. Verify provider access and symbol permissions.</div>}
  </div>;
}