import asyncio
import os
import time
from collections import defaultdict, deque
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from starlette.middleware.base import BaseHTTPMiddleware

load_dotenv()

API_KEY = os.getenv("TWELVE_DATA_API_KEY", "").strip()
BASE_URL = os.getenv("TWELVE_DATA_BASE_URL", "https://api.twelvedata.com").rstrip("/")
ORIGINS = [x.strip() for x in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if x.strip()]
HOSTS = [x.strip() for x in os.getenv("ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if x.strip()]
RATE_LIMIT = int(os.getenv("API_RATE_LIMIT_PER_MINUTE", "60"))

app = FastAPI(title="TradeInstinct API", version="1.1.0", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=HOSTS)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["Accept", "Content-Type"],
)

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        response.headers["Cache-Control"] = "no-store" if request.url.path.startswith("/api/") else "public, max-age=300"
        response.headers["Cross-Origin-Resource-Policy"] = "same-site"
        return response

app.add_middleware(SecurityHeadersMiddleware)

# Per-process fallback limiter. For multi-instance production, use Redis-backed limiting at the edge.
_hits: dict[str, deque[float]] = defaultdict(deque)
_hits_lock = asyncio.Lock()

@app.middleware("http")
async def limit_requests(request: Request, call_next):
    if request.url.path.startswith("/api/"):
        ip = request.headers.get("x-real-ip") or (request.client.host if request.client else "unknown")
        now = time.monotonic()
        async with _hits_lock:
            bucket = _hits[ip]
            while bucket and now - bucket[0] > 60:
                bucket.popleft()
            if len(bucket) >= RATE_LIMIT:
                return __import__("fastapi").responses.JSONResponse(
                    {"detail": "Too many requests. Try again later."}, status_code=429,
                    headers={"Retry-After": "60"}
                )
            bucket.append(now)
            if len(_hits) > 10000:
                for key in list(_hits)[:2000]:
                    if not _hits[key]:
                        _hits.pop(key, None)
    return await call_next(request)

_market_cache: dict[str, Any] = {"at": 0.0, "payload": None}
_market_lock = asyncio.Lock()

MARKETS = [
    {"symbol": "XAU/USD", "name": "Gold / US Dollar"},
    {"symbol": "EUR/USD", "name": "Euro / US Dollar"},
    {"symbol": "GBP/USD", "name": "British Pound / US Dollar"},
    {"symbol": "BTC/USD", "name": "Bitcoin / US Dollar"},
    {"symbol": "ETH/USD", "name": "Ethereum / US Dollar"},
]
ALLOWED_INTERVALS = {"1min", "5min", "15min", "1h", "4h", "1day"}

async def provider_get(path: str, params: dict[str, Any]) -> dict[str, Any]:
    if not API_KEY:
        raise HTTPException(status_code=503, detail="Market data is not configured.")
    # Never log or return the provider key. Redirects are disabled to avoid leaking query credentials.
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=5.0), follow_redirects=False) as client:
            response = await client.get(f"{BASE_URL}/{path}", params={**params, "apikey": API_KEY})
            response.raise_for_status()
            data = response.json()
    except (httpx.TimeoutException, httpx.NetworkError, httpx.HTTPStatusError, ValueError):
        raise HTTPException(status_code=502, detail="Market data provider is temporarily unavailable.")
    if isinstance(data, dict) and data.get("status") == "error":
        raise HTTPException(status_code=502, detail="Market data provider rejected the request.")
    return data

@app.get("/health")
async def health():
    return {"status": "ok", "service": "tradeinstinct-api", "time": datetime.now(timezone.utc).isoformat()}

async def fetch_market_quotes():
    now = asyncio.get_running_loop().time()
    if _market_cache["payload"] is not None and now - _market_cache["at"] < 60:
        return _market_cache["payload"]
    async with _market_lock:
        now = asyncio.get_running_loop().time()
        if _market_cache["payload"] is not None and now - _market_cache["at"] < 60:
            return _market_cache["payload"]
        quotes = []
        for item in MARKETS:
            try:
                data = await provider_get("quote", {"symbol": item["symbol"]})
                price = float(data["close"]) if data.get("close") not in (None, "") else None
                change = float(data["change"]) if data.get("change") not in (None, "") else None
                percent = float(data["percent_change"]) if data.get("percent_change") not in (None, "") else None
                quotes.append({**item, "price": price, "change": change, "percent": percent,
                               "status": "live" if price is not None else "unavailable"})
            except (HTTPException, TypeError, ValueError, KeyError):
                quotes.append({**item, "price": None, "change": None, "percent": None, "status": "unavailable"})
        payload = {"quotes": quotes, "provider": "Twelve Data", "message": None}
        _market_cache["at"] = asyncio.get_running_loop().time()
        _market_cache["payload"] = payload
        return payload

@app.get("/api/markets")
async def markets():
    return await fetch_market_quotes()

@app.get("/api/candles")
async def candles(symbol: str = "XAU/USD", interval: str = "5min", outputsize: int = 250):
    if symbol not in {x["symbol"] for x in MARKETS}:
        raise HTTPException(status_code=400, detail="Unsupported symbol.")
    if interval not in ALLOWED_INTERVALS:
        raise HTTPException(status_code=400, detail="Unsupported interval.")
    outputsize = max(20, min(outputsize, 500))
    data = await provider_get("time_series", {
        "symbol": symbol, "interval": interval, "outputsize": outputsize,
        "format": "JSON", "timezone": "UTC"
    })
    result = []
    for row in reversed(data.get("values", [])):
        try:
            try:
                dt = datetime.strptime(row["datetime"], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
            except ValueError:
                dt = datetime.strptime(row["datetime"], "%Y-%m-%d").replace(tzinfo=timezone.utc)
            result.append({"time": int(dt.timestamp()), "open": float(row["open"]),
                           "high": float(row["high"]), "low": float(row["low"]), "close": float(row["close"])})
        except (KeyError, TypeError, ValueError):
            continue
    return {"symbol": symbol, "interval": interval, "candles": result, "provider": "Twelve Data"}

@app.websocket("/ws/markets")
async def market_stream(websocket: WebSocket):
    origin = websocket.headers.get("origin")
    if origin and origin not in ORIGINS:
        await websocket.close(code=1008)
        return
    await websocket.accept()
    try:
        # REST polling fallback, not a provider tick stream. Do not market this as real-time tick data.
        while True:
            response = await fetch_market_quotes()
            await websocket.send_json({"type": "quotes", "quotes": response["quotes"],
                                       "timestamp": datetime.now(timezone.utc).isoformat()})
            await asyncio.sleep(60)
    except (WebSocketDisconnect, RuntimeError):
        return
