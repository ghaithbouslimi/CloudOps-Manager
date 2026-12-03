# Troubleshooting

Start with `docker compose ps`, `docker compose logs --tail=100 api web proxy db`, and `curl --fail http://localhost:8088/api/health`. Inspect logs privately; do not publish `.env`, database URLs or cookies.

| Symptom | Diagnosis and action |
| --- | --- |
| Port occupied | Run `node --env-file=.env scripts/check-port.mjs`; inspect Linux `ss -lntp` or Windows `Get-NetTCPConnection -LocalPort 8088`. Change HTTP_PORT and APP_ORIGIN together. Preserve unrelated services. |
| Docker unavailable | Start Docker Desktop/Linux Docker service and check `docker info` and account permission. |
| Disk full while building | Inspect both source disk and Docker data disk. Move this project's build/data to storage with capacity using Docker's supported settings. Do not delete unrelated files or global caches without authorization. |
| Database unavailable | Inspect db health/logs, disk capacity and POSTGRES_* configuration. Changing POSTGRES_PASSWORD does not update a password in an already initialized volume. Restore matching settings or intentionally rotate credentials; do not delete the volume. |
| Failed migration | Preserve data, inspect API/db errors and the migrations table, correct the release then recreate API. Do not enable synchronize or delete migration history. |
| HTTP401 | Session absent/expired (two-hour JWT), removed account, changed JWT secret or Secure cookie over HTTP. Sign in again; use COOKIE_SECURE=true for HTTPS and false for local HTTP. Inspect attributes without copying token values. |
| HTTP403 | Read response to distinguish role denial from Origin denial. Viewer cannot mutate. APP_ORIGIN must exactly match scheme/host/port, no trailing slash. Preserve Origin through proxy; direct non-browser mutation clients must send it explicitly. |
| Login429 | Login attempts are limited per API-observed address for 15 minutes. Wait for the window. Proxy clients may share an observed address in this student setup; do not remove protection publicly. |
| CORS errors | Browser calls relative /api through the same origin as the page. Do not point browser calls to Docker DNS/separate API ports. Inspect Network for actual request URL. |
| Incorrect API URL | api:3001 and db:5432 are Docker-internal. Browser calls http://HOST:8088/api; native Next development rewrites to local API3001. |
| Frontend works, API unreachable | Test /api/health; inspect API readiness, migration and proxy logs. Recreate this project's proxy after API replacement if nginx cached its old Docker address. Do not publish DB ports. |
| Restarting containers | Inspect `docker compose ps -a` and service logs. `restart` does not apply edited environment; use `up -d --force-recreate api` after correcting settings. |
| Missing metrics | Check RUNNING server, valid interval, MONITORING_ENABLED not false, API simulator logs and selected chart period. Wait one interval. Missing/stale samples must be no data. Demo requires Admin/DevOps and a RUNNING server. |
| No breach | Enabled rule required; comparison is strictly >. Demo99 breaches threshold85, not threshold99. Existing active incident is reused. Recovery10 resolves threshold85 automatically. |
| Delete409 | Referenced resources/history are protected. Disable rule or mark server STOPPED instead of deleting history. Application server/environment must share a project. |
| LAN login denied | Every browser and APP_ORIGIN must use the same guest LAN origin. localhost on another machine means that machine; inspect NAT/bridge/firewall settings. |

Normal shutdown `docker compose down` preserves the volume; restart with `docker compose up -d --wait`. See [operations](operations.md) for backup/restore/rollback. Avoid `down --volumes` and global prune commands when diagnosing this project.
