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
npm ci
npm run browser:install   # Only for JS-rendered boards, discovery and PDF exports
cp ../.env.example .env   # Fill in real values locally
npm run dev               # Runs on http://localhost:5000
```

Run `npm test` in `backend/` for offline tests. To inspect a live board without MongoDB,
AI calls or notifications, run `node scripts/check_boards.js Amazon "SDE I Intern"`.
Omit both arguments to check every active seed. A failed board exits with code 1.
Run `node scripts/audit_72_companies.js` for a per-company report of raw listings, sample links
and filter drops in `tmp/reports/job-board-audit.md`. The script reads the current seed list.
A partial result means a source hit a page limit or stopped during pagination. The report counts raw listings before the candidate filters.

### How the search works

1. `utils/companies.js` lists employers and their feeds. `services/ats/AdapterFactory.js` picks a reader.
2. The reader fetches JSON or HTML. A few sites need Playwright. Workday reads each board’s India filters and scans up to 200 listings per company per run, shared across all searches before deduplication. Accenture uses targeted early-career searches within Software Engineering. Overlapping postings count once. Amazon scans up to 1,000 per query.
3. `services/pipeline/validationService.js` removes duplicate IDs and applies the employer filters.
4. `services/geminiService.js` checks the cache, then tries Gemini and Groq. The optional local score is a rule-based estimate.
5. The React jobs page searches the current database view by role, company and location. It does not start a new scrape. Matched jobs are new, open listings scoring at least 70.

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

Use `main` for both services. Render can also build from the repository root using the compatibility Dockerfile. For an existing Render service, check its branch and root directory together before deploying. Verify `/health` returns `accountApi: true` on the updated build, then check that a signed-in request to `/api/auth/me` returns a user. An anonymous 401 alone cannot verify that the route exists.

- **Root Directory**: `backend`
- **Runtime**: Docker (`./Dockerfile`)
- **Health Check Path**: `/health`
- **Build Command**: handled by `backend/Dockerfile` (`npm ci --omit=dev` + Playwright Chromium)
- **Start Command**: `node index.js` (Dockerfile `CMD`)
- **Required Env Vars**: `NODE_ENV=production`, `PORT=3000`, `BACKGROUND_JOBS_ENABLED=false`, `SEED_COMPANIES_ON_START=false`, `MONGO_URI`, `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `SYSTEM_INTERNAL_SECRET`, `AGENT_SECRET`, `FRONTEND_URL` (your Vercel origin, e.g. `https://your-app.vercel.app`, comma-separated if multiple)
- **AI keys**: Set `GEMINI_API_KEYS` and `GROQ_API_KEYS` as comma-separated lists. Single `*_API_KEY` and numbered `*_API_KEY_1` values also work. Configure the same secrets in GitHub Actions for the scheduled pipeline. Keep all AI keys off Vercel.
- Do **not** set `TELEGRAM_*` credentials on Render when GitHub Actions owns Telegram polling.

Manual runs default to two parallel scrapes. GitHub Actions sets `SCRAPE_CONCURRENCY=8`.
The scheduled GitHub pipeline syncs the seed list unless `SEED_COMPANIES_ON_JOB=false`.
A full sync updates the managed companies and deactivates retired seeds. It preserves job history.
To run it manually, use `node scripts/sync_companies_seed.js` from `backend/` with the intended database configured.
Pass names such as `Thales Postman` for an endpoint-only update of existing companies.

### Vercel (`frontend/`)

- **Root Directory**: `frontend`
- **Framework Preset**: Vite
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Env Vars**: `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_BACKEND_URL=https://jobfinder-s716.onrender.com`
- `frontend/vercel.json` rewrites `/api/:path*` and `/admin/api/:path*` to `https://jobfinder-s716.onrender.com` and falls back all other routes to `/index.html`. Socket.IO connects directly to `VITE_BACKEND_URL` (Vercel rewrites do not proxy WebSockets).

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
