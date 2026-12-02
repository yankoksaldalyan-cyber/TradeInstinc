import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, BarChart3, Bell, ChevronDown, CircleHelp, Command, Globe2,
  LayoutDashboard, Menu, Search, Settings2, ShieldCheck, SlidersHorizontal,
  Sparkles, Star, TrendingDown, TrendingUp, Wallet, Waves
} from "lucide-react";
import Chart from "./Chart";
import { getCandles, getMarkets, streamUrl } from "./api";
import type { Candle, Quote } from "./types";

const symbols = [
  { symbol: "XAU/USD", name: "Gold / US Dollar", provider: "XAU/USD" },
  { symbol: "EUR/USD", name: "Euro / US Dollar", provider: "EUR/USD" },
  { symbol: "GBP/USD", name: "British Pound / US Dollar", provider: "GBP/USD" },
  { symbol: "BTC/USD", name: "Bitcoin / US Dollar", provider: "BTC/USD" },
  { symbol: "ETH/USD", name: "Ethereum / US Dollar", provider: "ETH/USD" }
];
const intervals = ["1min", "5min", "15min", "1h", "4h", "1day"];
const fmt = (n: number | null, digits = 2) => n == null ? "—" : n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export default function App() {
  const [symbol, setSymbol] = useState("XAU/USD");
  const [interval, setInterval] = useState("5min");
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [busy, setBusy] = useState(true);
  const [marketBusy, setMarketBusy] = useState(true);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [streamState, setStreamState] = useState("Connecting");

  const loadMarkets = useCallback(async () => {
    setMarketBusy(true);
    try {
      const result = await getMarkets();
      setQuotes(result.quotes || []);
      setError(result.message || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Market service unavailable");
      setQuotes([]);
    } finally { setMarketBusy(false); }
  }, []);

  const loadCandles = useCallback(async () => {
    setBusy(true);
    try {
      setCandles(await getCandles(symbol, interval));
      setError("");
    } catch (e) {
      setCandles([]);
      setError(e instanceof Error ? e.message : "Could not load candles");
    } finally { setBusy(false); }
  }, [symbol, interval]);

  useEffect(() => { void loadMarkets(); }, [loadMarkets]);
  useEffect(() => { void loadCandles(); }, [loadCandles]);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout>;
    let alive = true;
    const connect = () => {
      if (!alive) return;
      try {
        ws = new WebSocket(streamUrl());
        ws.onopen = () => setStreamState("Connected");
        ws.onmessage = event => {
          try {
            const payload = JSON.parse(event.data);
            if (payload.type === "quotes" && Array.isArray(payload.quotes)) setQuotes(payload.quotes);
          } catch { /* ignore malformed frames */ }
        };
        ws.onerror = () => setStreamState("Unavailable");
        ws.onclose = () => {
          setStreamState("Reconnecting");
          if (alive) retry = setTimeout(connect, 5000);
        };
      } catch { setStreamState("Unavailable"); }
    };
    connect();
    return () => { alive = false; clearTimeout(retry); ws?.close(); };
  }, []);

  const selected = symbols.find(s => s.symbol === symbol)!;
  const activeQuote = quotes.find(q => q.symbol === symbol || q.symbol === selected.provider);
  const filtered = useMemo(() => symbols.filter(s => `${s.symbol} ${s.name}`.toLowerCase().includes(search.toLowerCase())), [search]);

  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
      <div className="brand"><div className="brand-mark"><Activity size={20}/></div><div><b>TRADE<span>INSTINCT</span></b><small>MARKET INTELLIGENCE</small></div></div>
      <div className="workspace"><div className="workspace-icon">TI</div><div><b>Personal Workspace</b><small>Global markets</small></div><ChevronDown size={14}/></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>
        <a className="nav-item active"><LayoutDashboard size={17}/> Overview</a>
        <a className="nav-item"><BarChart3 size={17}/> Advanced Chart</a>
        <a className="nav-item"><Waves size={17}/> Market Scanner <span className="soon">SOON</span></a>
        <a className="nav-item"><Sparkles size={17}/> AI Insights <span className="soon">SOON</span></a>
        <a className="nav-item"><Star size={17}/> Watchlists</a>
      </nav>
      <div className="nav-label">PREFERENCES</div>
      <nav>
        <a className="nav-item"><Bell size={17}/> Alerts <span className="soon">SOON</span></a>
        <a className="nav-item"><Settings2 size={17}/> Settings</a>
      </nav>
      <div className="sidebar-bottom">
        <div className="help-card"><div className="help-icon"><CircleHelp size={17}/></div><b>Need a hand?</b><p>Explore the platform guide and market data status.</p><button>Open help center</button></div>
        <div className="profile"><div className="avatar">TI</div><div><b>Guest account</b><small>Local preview</small></div><ChevronDown size={15}/></div>
      </div>
    </aside>

    <main className="main">
      <header className="topbar">
        <button className="mobile-menu" onClick={() => setMenuOpen(v => !v)}><Menu size={19}/></button>
        <div className="crumb">Workspace <span>/</span> <b>Overview</b></div>
        <div className="top-actions"><div className="market-status"><i className={streamState === "Connected" ? "green-dot" : "amber-dot"}/>{streamState}</div><button className="icon-btn"><Search size={17}/></button><button className="icon-btn"><Bell size={17}/></button><div className="top-avatar">TI</div></div>
      </header>

      <div className="content">
        <section className="welcome-row"><div><div className="eyebrow"><Globe2 size={13}/> GLOBAL MARKET OVERVIEW</div><h1>Market intelligence, <em>in focus.</em></h1><p>Track global markets with clarity, precision and context.</p></div><div className="date-chip"><span className="live-pulse"/> MARKET DATA CONNECTION <b>{streamState.toUpperCase()}</b></div></section>

        {error && <div className="error-banner"><ShieldCheck size={16}/><span>{error}. Live market data requires a configured backend and an authorized provider plan.</span></div>}

        <section className="section-head"><div><h2>Market pulse</h2><p>Live quotes from your selected markets</p></div><button className="subtle-btn" onClick={() => void loadMarkets()}><Activity size={14}/> Refresh data</button></section>
        <div className="market-grid">
          {symbols.slice(0, 5).map((s, i) => {
            const q = quotes.find(x => x.symbol === s.symbol || x.symbol === s.provider);
            const positive = (q?.change ?? 0) >= 0;
            return <button key={s.symbol} className={`market-card ${symbol === s.symbol ? "selected" : ""}`} onClick={() => setSymbol(s.symbol)}>
              <div className="market-card-top"><div className={`asset-icon asset-${i}`}>{["Au","€","£","₿","Ξ"][i]}</div><div className="asset-title"><b>{s.symbol}</b><small>{s.name}</small></div><Star size={14} className="star-icon"/></div>
              <div className="market-price">{marketBusy ? "Loading…" : fmt(q?.price ?? null, s.symbol.includes("BTC") ? 1 : 2)}</div>
              <div className={`market-change ${positive ? "up" : "down"}`}>{q?.change == null ? "Data unavailable" : <>{positive ? <TrendingUp size={13}/> : <TrendingDown size={13}/>} {positive ? "+" : ""}{fmt(q.change)} ({fmt(q.percent)}%)</>}</div>
              <div className="card-foot"><span>{q?.status === "live" ? "LIVE" : q?.status === "delayed" ? "DELAYED" : "AWAITING DATA"}</span><span>USD</span></div>
            </button>;
          })}
        </div>

        <section className="section-head chart-section-head"><div><h2>Advanced chart</h2><p>Technical view · Provider-sourced historical candles</p></div><div className="chart-tools"><button className="subtle-btn"><SlidersHorizontal size={14}/> Indicators</button><button className="subtle-btn"><Command size={14}/> Layout</button></div></section>
        <section className="chart-panel">
          <div className="chart-toolbar"><div className="instrument"><div className="gold-icon">{symbol.startsWith("XAU") ? "Au" : symbol.startsWith("BTC") ? "₿" : symbol.slice(0,1)}</div><div><b>{symbol}</b><small>{selected.name}</small></div><ChevronDown size={15}/></div><div className="timeframes">{intervals.map(t => <button key={t} className={interval === t ? "tf-active" : ""} onClick={() => setInterval(t)}>{t.toUpperCase()}</button>)}</div><button className="icon-btn"><SlidersHorizontal size={16}/></button></div>
          <div className="chart-meta"><div><span>LAST PRICE</span><b>{fmt(activeQuote?.price ?? candles.at(-1)?.close ?? null, 2)}</b><small className={(activeQuote?.change ?? 0) >= 0 ? "up" : "down"}>{activeQuote?.percent == null ? "—" : `${activeQuote.change! >= 0 ? "+" : ""}${fmt(activeQuote.percent)}%`}</small></div><div><span>MARKET</span><b>{activeQuote?.status?.toUpperCase() ?? "NO FEED"}</b></div><div><span>TIMEFRAME</span><b>{interval.toUpperCase()}</b></div></div>
          <Chart candles={candles} loading={busy}/>
          <div className="chart-footer"><span>Chart engine: Lightweight Charts</span><span>Prices are supplied by the configured data provider</span></div>
        </section>

        <div className="bottom-grid">
          <section className="panel"><div className="panel-heading"><div><h3>Watchlist</h3><p>Your selected instruments</p></div><button className="text-btn">Manage</button></div><div className="watch-search"><Search size={14}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search instruments"/></div>
            {filtered.map(s => { const q = quotes.find(x => x.symbol === s.symbol || x.symbol === s.provider); return <button className="watch-row" key={s.symbol} onClick={() => setSymbol(s.symbol)}><div><b>{s.symbol}</b><small>{s.name}</small></div><strong>{fmt(q?.price ?? null, 2)}</strong><span className={(q?.change ?? 0) >= 0 ? "up" : "down"}>{q?.percent == null ? "—" : `${q.change! >= 0 ? "+" : ""}${fmt(q.percent)}%`}</span></button>; })}
          </section>
          <section className="panel intelligence"><div className="panel-heading"><div><h3>Market intelligence</h3><p>Context before conviction</p></div><span className="beta">IN DEVELOPMENT</span></div><div className="intel-empty"><div className="intel-orb"><Sparkles size={22}/></div><b>Analysis layer coming online</b><p>AI-assisted market summaries, volatility context and technical levels will appear here when the analysis service is connected.</p></div></section>
        </div>
        <footer><span>© 2026 TradeInstinct. Independent market intelligence.</span><span>Market data is informational, not investment advice.</span></footer>
      </div>
    </main>
  </div>;
}