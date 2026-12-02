export type Candle = { time: number; open: number; high: number; low: number; close: number };
export type Quote = {
  symbol: string; name: string; price: number | null; change: number | null;
  percent: number | null; status: "live" | "delayed" | "unavailable";
};
export type MarketResponse = { quotes: Quote[]; provider: string; message?: string };