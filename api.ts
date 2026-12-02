import type { Candle, MarketResponse } from "./types";

// Same-origin by default: production traffic goes through Nginx, not directly to the API port.
const API = (import.meta.env.VITE_API_BASE ?? "").replace(/\/$/, "");

async function safeJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
    return await response.json() as T;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function getMarkets(): Promise<MarketResponse> {
  return safeJson<MarketResponse>(`${API}/api/markets`);
}

export async function getCandles(symbol: string, interval: string): Promise<Candle[]> {
  const query = new URLSearchParams({ symbol, interval, outputsize: "250" });
  const data = await safeJson<{ candles: Candle[] }>(`${API}/api/candles?${query}`);
  return data.candles;
}

export function streamUrl() {
  const base = API || window.location.origin;
  return base.replace(/^http/, "ws") + "/ws/markets";
}
