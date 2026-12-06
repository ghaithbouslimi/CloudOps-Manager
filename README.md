# CloudOps Manager

Infrastructure administration console for the CIM 2026-2027 assignment. Next.js App Router + NestJS REST API + TypeORM + PostgreSQL, packaged with Docker Compose. Registered machines are inventory records. All monitoring is clearly labeled **Simulated data**; this application never provisions or connects to cloud servers.

## Start the demonstration

Requirements: Docker Engine/Desktop with Compose v2, Node.js24 for setup/verification, an available HTTP port8088, and enough local resources to build both TypeScript applications (start with 4 CPUs, 8GiB RAM and 10GiB free disk; validate on your VM).

From this `source` directory:

```sh
npm ci
npm run setup
npm run check-port
docker compose config --quiet
docker compose up -d --build --wait
docker compose exec api node apps/api/dist/database/seeds/seed.js
```

Open **http://localhost:8088**. The browser uses `/api` on the same origin. Only the proxy port is published; PostgreSQL, NestJS and Next.js remain inside Compose networks. Schema migrations run before the API listens. Named PostgreSQL storage survives normal shutdown/restart.

`npm run setup` creates an ignored `.env` with random database/JWT/demo passwords and preserves an existing file. Read your local `.env` privately for the passwords; do not commit or share it. Seed accounts:

| Email | Role | Password setting |
| --- | --- | --- |
| admin@cloudops.local | ADMIN | DEMO_ADMIN_PASSWORD |
| devops@cloudops.local | DEVOPS | DEMO_DEVOPS_PASSWORD |
| viewer@cloudops.local | VIEWER | DEMO_VIEWER_PASSWORD |

Seeding is repeatable and preserves existing users/passwords. To create your own initial administrator instead, pass `ADMIN_EMAIL`, `ADMIN_NAME`, and `ADMIN_PASSWORD` to `docker compose exec -e ... api node apps/api/dist/database/seeds/create-admin.js`. Use a password of at least12 characters, at most72 UTF-8 bytes. Do not put real passwords into tracked files or shell history.

If you change the HTTP port, change `HTTP_PORT` and `APP_ORIGIN` together in `.env`. For a LAN demonstration use the exact host/IP and port in `APP_ORIGIN` and open that address in every browser. HTTPS requires `COOKIE_SECURE=true` and an HTTPS `APP_ORIGIN`; see the VPS guide.

## Deploy on a Linux VM

Tested on Red Hat Enterprise Linux 10.2 in VirtualBox (also fine on Ubuntu). The VM needs Docker Engine with the Compose plugin, Git, OpenSSL and at least 8 GiB free disk. Node.js is not needed on the VM.

```sh
git clone https://github.com/ghaithbouslimi/CloudOps-Manager.git
cd CloudOps-Manager
./scripts/setup-env.sh http://localhost:8089   # the exact URL origin your browser will use
docker compose up -d --build --wait
docker compose exec -T api node apps/api/dist/database/seeds/seed.js
```

With a VirtualBox NAT forward from host 8089 to guest 8088, open **http://localhost:8089** on the host.

Running a second copy on the same machine? In its `.env` change `COMPOSE_PROJECT_NAME` (otherwise Compose takes over the first copy's containers and database) and `HTTP_PORT`, and make `APP_ORIGIN` use the new port. Disk resizing, SSH access, SELinux, persistence checks, updates and troubleshooting are in the [VM runbook](docs/vm-runbook.md).

## Features

- Admin: users/roles, team assignments, projects, and development/staging/production environments.
- Admin/DevOps: server and application CRUD, CPU/RAM alert rules, deterministic breach/recovery, acknowledgment and resolution with audit actors/timestamps.
- Viewer: business-resource browsing, dashboard and monitoring; own name/password editing for every role.
- Persisted bounded metric history, sample availability, stale/no-data handling, incident deduplication and protected history.
- Responsive interface with filters, pagination, relational selectors, charts, validation, confirmations and session expiry handling.

**Viewer sign-up with approval:** the sign-in page has a **Request Viewer access** link. A request creates no account. Administrators see waiting requests under **Operations → Access requests**, with a counter in the menu and a reminder on the Overview. The first administrator who clicks **Approve** creates a `VIEWER` account (the person signs in with the password they chose) or **Reject** refuses it; the decision, the administrator and the time are recorded. Requests expire after 30 days, and at most 5 requests per hour are accepted from one address.

Apart from approved sign-ups, accounts are created by administrators. All business access requires a JWT session stored in an HttpOnly cookie; every mutation also requires an exact configured Origin. Read permissions are global across the workspace, as documented in [RBAC](docs/rbac.md).

## Development and checks

For native development supply a PostgreSQL database in `DATABASE_URL`, set `APP_ORIGIN=http://localhost:3000`, then run:

```sh
npm ci
npm run seed
npm run dev
```

Next.js on3000 proxies `/api` to NestJS on3001. The frontend never connects to PostgreSQL. For the standard Compose deployment restore `APP_ORIGIN=http://localhost:8088`.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
docker compose config --quiet
```

Browser testing requires `npx playwright install chromium`. Acceptance tests create uniquely named records and retain incident evidence. Run them against an isolated test database with `MONITORING_ENABLED=false` and the three seeded account passwords in `.env`; set `E2E_BASE_URL` to your running application. Never run fixture-creation tests against production. Restore regular monitoring afterward. See [executed acceptance evidence](docs/acceptance.md) for actual outcomes and pending checks.

## Operations and documentation

```sh
docker compose ps
docker compose logs --tail=100 api web proxy
docker compose restart
docker compose down
```

`down` preserves the named database volume. `down -v` destroys this project's database and is not a normal shutdown command. Never run global Docker cleanup commands for this project.

- [Requirements and traceability](docs/requirements.md), [architecture](docs/architecture.md), [data model](docs/data-model.md), [API contract](docs/api-contract.md), [code map](docs/code-map.md)
- Interactive OpenAPI at `/api/docs` and JSON at `/api/docs-json`
- [VM runbook (executed on RHEL 10.2)](docs/vm-runbook.md), [Local VM deployment options](docs/deployment-vm.md), [existing VPS deployment](docs/deployment-vps.md), [optional cloud deployment (Vercel + Render + Neon)](docs/deployment-cloud.md)
- [Git workflow, branching model and CI](docs/git-workflow.md)
- [Backup, restore and rollback](docs/operations.md), [troubleshooting](docs/troubleshooting.md), [presentation script](docs/presentation.md)

PostgreSQL was chosen for relational constraints, transactions, native UTC timestamps and partial unique indexes that protect active incidents. Node24, Next16.4.6, Nest11.2.10 and TypeORM0.3.31 are pinned/locked; compatibility references and rationale are in the architecture document. Use `npm ci` for reproducible dependency installation.

Local/institutional VM deployment requires no additional hosting subscription; electricity and existing hardware still have costs. An already-paid VPS may require no additional hosting expenditure. No remote service, billable resource, or GitHub publication is created by these instructions. No public deployment URL is claimed.

The production dependency audit currently reports three moderate transitive TypeORM/glob/minimatch advisories, with no high or critical findings. The application uses explicit migration/entity classes and does not accept filesystem patterns; see the acceptance report for the remaining risk and upgrade rationale. The current workstation also ran short of C: disk space during browser installation; future builds require adequate free space even though the source lives on D:.
