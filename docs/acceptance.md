# Acceptance evidence

On November 16, 2026, the complete Playwright acceptance suite passed **4 tests in 37.2 seconds** against the native Next.js server at `http://localhost:3000`, forwarding real `/api` requests to NestJS and an isolated local PostgreSQL 18 database. The simulator was disabled during this deterministic suite (`MONITORING_ENABLED=false`). No backend responses were mocked. Installed Chrome was used for desktop and narrow-viewport tests.

## Executed workflow evidence

| Area | Assertions that passed |
| --- | --- |
| Authentication | Real login, HttpOnly/SameSite=Strict cookie, safe profile response, own-profile rename persisted, reload session, logout, anonymous 401 |
| Organization | Admin creates user/team/project/environment; assigns role/team; duplicate environment rejected; role changes reflected in an existing session |
| Inventory | DevOps creates server/application; Viewer browses project/provider/region/status filters and bounded pagination |
| RBAC | Direct Viewer POST/PATCH/DELETE denied with 403; DevOps organization mutation denied; users denied/hidden; profile role escalation rejected with 400 |
| Validation and CSRF | Invalid IP, bounded history/list size, missing/foreign Origin rejected; authentication errors do not expose hashes, stack traces or configuration |
| Relationships | Cross-project application and parent moves rejected with 409; referenced server/rule/environment deletion protected with 409; own-account deletion rejected |
| No-data handling | New server has empty metrics, null availability/latest, and dashboard noData=1 rather than available=1 |
| Monitoring | CPU/RAM breach=99 and recovery=10 persisted; chronological bounded history; availability calculated from saved samples |
| Incidents | Strict threshold boundary (99 is not greater than 99); four concurrent repeated breach requests retain one active incident; acknowledgment/manual/recovery/disable resolution audit |
| Dashboard | Project-scoped persisted counts, availability partition, active severity totals and recent incident history |
| Browser | Admin creates team/project through real forms and searches saved records; session survives reload without uncaught page errors; Viewer uses 390x844 layout, reads persisted SVG chart, sees no write/admin controls or page overflow |

The suite creates uniquely named records and preserves incident history. It never deletes unrelated records. Successful screenshots are stored in ignored `.local/qa-dashboard.png` and `.local/qa-mobile.png` for visual review. A subsequent visual review found a desktop sidebar overlap on short viewports; its correction and targeted verification are reported by the orchestrator/frontend owner separately.

## Exact executed command

From `source`, with `.env` configured, demo accounts seeded, and native services already running:

```powershell
New-Item -ItemType Directory -Path '.local/tmp' -Force | Out-Null
$env:TEMP=(Join-Path (Get-Location) '.local/tmp')
$env:TMP=$env:TEMP
$env:PLAYWRIGHT_CHANNEL='chrome'
node --env-file=.env node_modules/@playwright/test/cli.js test
```

APP_ORIGIN was `http://localhost:3000`; E2E_BASE_URL was unset for the final full suite. Configuration defaults to APP_ORIGIN and supports E2E_BASE_URL for another entry point. API Origin continues to use APP_ORIGIN for direct backend tests. `npm run test:e2e` is the ordinary equivalent; set PLAYWRIGHT_CHANNEL=chrome to reuse installed Chrome, or install bundled Chromium with `npx playwright install chromium` when storage allows.

The suite uses `admin@cloudops.local`, `devops@cloudops.local`, and `viewer@cloudops.local` with generated passwords from ignored `.env`. Passwords are not printed. Failure traces/screenshots are ignored local artifacts.

## Defects found and retested

The first API run reached protected server deletion, where PostgreSQL 18 returned SQLSTATE 23001 and the API incorrectly returned HTTP 500. The orchestrator added conflict mapping and restarted the API; the final suite confirmed deletion returns 409 and retains history. An intermediate full-suite attempt failed with ECONNREFUSED while the frontend port was unavailable. The stable-service rerun passed. The browser entry point uses `/`, which renders the login console. All four tests were discovered successfully.

## Dependency security review

The orchestrator's production npm audit report in ignored `.local/audit.json` contains three moderate findings through TypeORM 0.3.31 -> glob/minimatch, with zero high or critical findings. Advisories concern filesystem glob traversal cancellation and pattern-amplification denial of service ([glob advisory](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4), [minimatch advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249)). TypeORM uses explicit entity/migration class arrays; request input does not become filesystem glob patterns. This reduces exposure for these flows but does not erase audit findings. The automatic npm fix requires a TypeORM major upgrade and was not applied without compatibility work. Review compatible patched dependencies before broader public production use.

## Final production and operational evidence

The final production Compose stack passed the same **4 tests in 21.1 seconds** through `http://localhost:8088` and PostgreSQL 17. No responses were mocked. The simulator was disabled during deterministic tests, then re-enabled. Desktop/mobile screenshots were visually reviewed. A targeted browser check clicked the final User access navigation item at 1280x720, confirmed its bounds above the footer, and opened Users after the sidebar scrolling fix.

| Check | Actual result |
| --- | --- |
| Static checks | Root lint/typecheck passed; final frontend typecheck with `--incremental false` and ESLint passed. |
| Units | `npm test`:5 business/security tests passed. |
| Production builds | Both multi-stage images built successfully, including Next TypeScript/page generation and Nest compilation. |
| Compose isolation | Configuration validation passed. All 4 services healthy. Only 8088 published; database 5432 and API 3001 internal. |
| Migrations | Initial versioned migration executed on empty native PostgreSQL 18 and Compose PostgreSQL 17. Synchronize disabled. |
| Fixtures | Native and Compose seeds each run twice without duplicate seeded users/servers/apps. |
| Native backup/restart | Separate restore matched5 users/5 servers/5 apps/87 metrics/5 incidents. Native database restart preserved counts; native test services/database stopped afterward. |
| Compose backup/restore | Provided Bash scripts executed via Git Bash. Separate `cloudops_restore_acceptance_20261116` matched4 users/4 servers/4 apps/80 metrics/3 incidents. Original preserved. |
| Compose persistence | Full `down` then `up -d --no-build --wait` preserved4/4/4/80/3 counts in the named volume. No volumes removed. |
| Recurring simulator | Enabled startup grew metrics 80->84; a later 16-second observation grew 96->100 for 4 servers. Normal generation remains enabled. |
| JWT and throttling | Correctly signed expired and incorrectly signed JWTs returned 401. Invalid login attempts 1-10 returned 401; attempt 11 returned 429. API then restarted to clear the intentional throttle. |
| OpenAPI/routes | `/`, `/login`, `/profile`, `/servers` returned 200; JSON contained concrete user/server mutation schemas. |
| Final state | All 4 services healthy at`http://localhost:8088`; simulator enabled. Local Git main initialized, secrets/backups/temp artifacts ignored. |

The production test used the earlier Chrome/TEMP configuration plus `E2E_BASE_URL=http://localhost:8088`, `APP_ORIGIN=http://localhost:8088`, and `MONITORING_ENABLED=false` in Compose. Default monitoring afterward is true. Test fixtures and incident history remain intentionally.

## Remaining limits

- Windows Docker/host access is verified. **Linux VM deployment verified on 2026-12-04**: RHEL 10.2 VirtualBox VM, fresh `git clone`, `scripts/setup-env.sh`, single `docker compose up -d --build --wait` (all 4 services healthy), seed, sign-in from the Windows host through a NAT forward (http://localhost:8089), and a full VM reboot after which the stack returned by itself with data intact (users/servers/applications 3/3/3; metrics 78 → 84). Details in [vm-runbook.md](vm-runbook.md). VPS, second LAN machine and public Internet deployment remain unexecuted.
- Public HTTPS, actual Secure-cookie behavior over TLS, domain/firewall configuration and remote backup storage are prepared but unexecuted; remote credentials were not supplied.
- GitHub Actions runs remotely on every push: workflow `verify` passed on `main` (first commit and the merged redesign) and on branch `design/midnight-aurora`. No public deployment URL is claimed.
- The three moderate dependency findings above remain. Throttling is in-memory for the selected single API instance and resets on restart.
- C: ran short of space during optional Chromium download. Its partial downloads were removed. Only 812 dependency cache files created during this task were relocated to ignored `.local/dependency-cache` on D:, with original paths in `moves.json`; older caches and unrelated files were preserved. Free adequate disk capacity before future builds. Installed Chrome enabled all browser tests.
- No paid services, cloud resources, hosting purchases or remote-server mutations occurred. Local hosting uses existing hardware without an additional subscription fee.
