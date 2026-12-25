# RoleNova

RoleNova is an automated ATS Discovery and Job Scraping Engine with a split monorepo layout:

- **`backend/`**: Node.js + Express API, Mongoose models, ATS scrapers, Socket.IO, Telegram listener, scheduler, and GitHub Actions scripts (deployed on Render).
- **`frontend/`**: Vite + React + React Router + Tailwind CSS + Clerk React dashboard (deployed on Vercel).

Legacy EJS templates remain temporarily under `backend/views/` and `backend/routes/frontendRoutes.js` until the React frontend is approved and verified.

## Repository Structure

```
jobfinder/
├── backend/              # Express API, scrapers, models, services, cron, scripts
│   ├── config/
│   ├── controllers/
│   ├── cron/
│   ├── middleware/
│   ├── models/
│   ├── routes/           # /api/*, /admin/api/*, /api/agent/* (Spidy)
│   ├── scripts/          # Job runners + maintenance scripts (incl. demote_extra_admins.js)
│   ├── services/         # ATS adapters, AI evaluation, Socket.IO, Telegram
│   └── Dockerfile
├── frontend/             # Vite + React + Tailwind + Clerk SPA
│   ├── src/
│   ├── vercel.json       # Rewrites /api/* and /admin/api/* to Render, fallback to index.html
│   └── vite.config.js    # Dev proxy to http://localhost:5000
├── .github/workflows/    # Scheduled pipeline, Telegram poll, and daily digest (cwd: backend)
├── render.yaml           # Render Docker config (rootDir: backend)
└── .env.example          # Backend env template (never commit real secrets)
```

## Local Development

### 1. Backend

```bash
cd backend
npm install
cp ../.env.example .env   # Fill in real values locally
npm run dev               # Runs on http://localhost:5000
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env      # Set VITE_CLERK_PUBLISHABLE_KEY
npm run dev               # Runs on http://localhost:5173
```

Vite proxies `/api`, `/admin/api`, and `/socket.io` to `http://localhost:5000`. All REST calls use relative paths and send the Clerk Bearer token.

## Deployment

### Render (`backend/`)

- **Root Directory**: `backend`
- **Runtime**: Docker (`./Dockerfile`)
- **Health Check Path**: `/health`
- **Build Command**: handled by `backend/Dockerfile` (`npm ci --omit=dev` + Playwright Chromium)
- **Start Command**: `node index.js` (Dockerfile `CMD`)
- **Required Env Vars**: `NODE_ENV=production`, `PORT=3000`, `BACKGROUND_JOBS_ENABLED=false`, `SEED_COMPANIES_ON_START=false`, `MONGO_URI`, `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `SYSTEM_INTERNAL_SECRET`, `AGENT_SECRET`, `FRONTEND_URL` (your Vercel origin, e.g. `https://your-app.vercel.app`, comma-separated if multiple)
- **AI Keys**: `GEMINI_API_KEY`, `GROQ_API_KEYS` (or `GROQ_API_KEY_1..4`), `OPENROUTER_API_KEY`, `CEREBRAS_API_KEY`, `DEEPSEEK_API_KEY`, `ZAI_API_KEY`, `LITELLM_BASE_URL`, `LITELLM_MASTER_KEY`
- Do **not** set `TELEGRAM_*` credentials on Render when GitHub Actions owns Telegram polling.

### Vercel (`frontend/`)

- **Root Directory**: `frontend`
- **Framework Preset**: Vite
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Env Vars**: `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_BACKEND_URL=https://jobfinder-rp67.onrender.com`
- `frontend/vercel.json` rewrites `/api/:path*` and `/admin/api/:path*` to `https://jobfinder-rp67.onrender.com` and falls back all other routes to `/index.html`. Socket.IO connects directly to `VITE_BACKEND_URL` (Vercel rewrites do not proxy WebSockets).

## Security & Admin Migration

- New signups receive `role: "viewer"`. Only the exact **verified** Clerk primary email `vbvrai1407@gmail.com` receives `role: "admin"` automatically.
- `requireAdmin` enforces `role === 'admin'` (or exact super-admin / valid `x-system-token`) across both Express routes and Socket.IO `pipeline:start` / `pipeline:stop` events.
- `/api/agent/*` (Spidy control plane) is unchanged and continues to authenticate with `x-agent-token` against `AGENT_SECRET`.
- To inspect or demote any pre-existing extra admin accounts in MongoDB (dry-run by default):

```bash
cd backend
node scripts/demote_extra_admins.js           # preview only
node scripts/demote_extra_admins.js --apply   # demote extra admins to viewer
```

## GitHub Actions

Scheduled workflows in `.github/workflows/` run with `working-directory: backend` and cache `backend/package-lock.json`:
- `pipeline.yml`: daily at 2:00 AM IST
- `telegram-poll.yml`: every 15 minutes
- `daily-digest.yml`: daily at 8:00 PM IST

## License

MIT
