# Optional cloud deployment: Vercel + Render + Neon

The graded deliverable is the self-hosted VM deployment ([vm-runbook.md](vm-runbook.md)). This page records an **optional** public deployment on free plans, done on 2026-12-06. No secrets are stored here.

```
Browser ──► Vercel (Next.js website) ──/api──► Render (NestJS API, Docker) ──► Neon (PostgreSQL)
```

Why three services: Vercel runs Next.js well, but the API has a monitoring timer that must run continuously (not serverless), and PostgreSQL needs its own host. The website forwards `/api/*` to `API_INTERNAL_URL` (see `apps/web/next.config.ts`), so the browser stays on one origin and the HttpOnly `SameSite=Strict` cookie keeps working. No code change was needed.

## 1. Neon (database)

1. Create a project (region close to the API, e.g. `eu-central-1` Frankfurt).
2. **Connect** → turn **Connection pooling off** (direct connection; migrations run at API start) → copy the connection string.
3. Store it privately (e.g. ignored `.local/cloud.env`), never in Git or chat.
4. Optional: copy existing data with `scripts/backup.sh` and `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction < backup.sql` (run from a `postgres:17-alpine` container if `psql` is not installed).

## 2. Render (API)

New **Web Service** → **Public Git Repository** (or a connected repo):

| Setting | Value |
| --- | --- |
| Language | Docker |
| Branch | `main` |
| Region | same as Neon |
| Dockerfile Path | `apps/api/Dockerfile` (build context: repository root) |
| Instance type | Free |
| Health check path | `/api/health` |

Environment variables:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | Neon direct connection string |
| `JWT_SECRET` | new random value (64 hex characters), not the one from any `.env` |
| `NODE_ENV` | `production` |
| `COOKIE_SECURE` | `true` |
| `APP_ORIGIN` | the exact Vercel production URL, no trailing slash |

Render provides `PORT`; the API already reads it and listens on `0.0.0.0`.

## 3. Vercel (website)

Import the repository (Vercel must have access to the GitHub account that owns it; a collaborator can deploy from a fork):

| Setting | Value |
| --- | --- |
| Framework | Next.js |
| Root Directory | `apps/web` |
| Node.js version | 24.x |
| Env `API_INTERNAL_URL` | the Render URL, e.g. `https://<service>.onrender.com` (Production and Preview) |
| Deployment Protection | Vercel Authentication for **previews only**, so the production URL is public |

After the first deploy, put the production URL into Render's `APP_ORIGIN` and redeploy the API.

## Checks performed

| Check | Result |
| --- | --- |
| `GET <render>/api/health` | `{"status":"ok","database":"ready"}` |
| `GET <vercel>/api/health` (through the rewrite) | same, proves Vercel → Render → Neon |
| Sign-in before `APP_ORIGIN` was set | 403 "Request origin is not allowed" (expected) |
| Sign-in with wrong password after | 401 "Invalid email or password" (origin accepted) |
| Real sign-in in the browser | worked |

## Limits and operations

- Render's free instance sleeps after ~15 minutes idle; the first request can take up to ~1 minute, and the simulator produces no samples while asleep.
- The login throttle keys on the client IP; behind Render's proxy all clients may share one limit. Acceptable for a demo.
- Each environment (PC, VM, cloud) has its own database and secrets; data does not synchronize.
- Updates: Vercel redeploys on every push to the connected branch. On Render use **Manual Deploy → Deploy latest commit** (public-repo services do not auto-deploy).
