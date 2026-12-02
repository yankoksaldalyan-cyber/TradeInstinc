# TradeInstinct — hardened development foundation

React + TypeScript frontend, Lightweight Charts, FastAPI market-data API and Twelve Data REST adapter. This package is a **development foundation**, not a fully audited production trading service.

## Run locally

### Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Put your Twelve Data key in backend/.env. Never put it in VITE_* variables.
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Frontend
```bash
npm install
npm run dev
```
The frontend defaults to same-origin `/api` paths in production. For local Vite development, set `VITE_API_BASE=http://localhost:8000` in a local `.env.local` file (do not put secrets there).

## Docker deployment
1. Copy `backend/.env.example` to `backend/.env` and add your private provider key.
2. Copy `.env.example` to root `.env`; set `ALLOWED_HOSTS` to your actual domain and `CORS_ORIGINS` to `https://your-domain`.
3. Run `docker compose up --build -d`.
4. Put the web service behind a TLS-enabled reverse proxy / Cloudflare. Do not expose port 8000 publicly.

## Security changes in this revision
- Provider key remains server-side; redirects are disabled on provider requests.
- API responses no longer echo provider exception details or secrets.
- Strict CORS allowlist, trusted-host allowlist and security response headers.
- API rate limiting in FastAPI plus Nginx edge rate limiting; WebSocket connection cap and origin check.
- Request timeouts, input allowlists and bounded candle count.
- Backend container runs as non-root, drops Linux capabilities, uses read-only root filesystem and does not publish its port to the host.
- Production frontend calls same-origin `/api`; fixed previous Docker API URL mismatch.
- Swagger/OpenAPI endpoints disabled in the deployed app.

## Not yet implemented — do not accept public customers yet
- User registration/login, MFA, password reset, email verification, roles and account isolation.
- PostgreSQL persistence, Redis-backed distributed rate limits/cache, audit log and admin console.
- Automated security tests, dependency scanning, penetration test, monitoring, restore-tested backups and incident response.
- A licensed provider WebSocket feed. `/ws/markets` is a 60-second REST polling fallback, not tick-by-tick live streaming.
- Billing/subscriptions, AI analysis engine, and commercial data-display rights approval.

Before launch, use TLS, set exact domains in both allowlists, rotate any exposed API key, run dependency/security scans, test backup restoration and obtain written data redistribution/display permission from Twelve Data. No code can guarantee that a site is impossible to hack.
