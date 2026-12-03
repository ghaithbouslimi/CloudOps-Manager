# Requirements, assumptions and traceability

Sources are the academic `MiniProjet2627.pdf` (three pages, including use-case and class diagrams), the twelve-page implementation prompt and the one-page additional instructions. The academic stack and diagrams remain the source of truth. The source directory was empty at initial inspection; no existing implementation required preservation. Requirements below describe intended scope, not a declaration that checks passed. Actual verification belongs in `acceptance.md` and phase outcomes in `progress.md`.

## Mandatory deliverable

A demonstrable infrastructure administration console using Next.js/TypeScript/App Router, NestJS/TypeScript/REST, PostgreSQL/TypeORM, JWT/Guards/RBAC and Docker Compose. It manages users, teams, projects, environments, server records, application records, simulated metrics and incident lifecycle. It has a responsive administration interface and real API integration. Documentation must cover architecture, data model, permissions, installation, local VM and existing VPS deployment, operations, troubleshooting, acceptance and a 5-10 minute demonstration. Prepare for GitHub without claiming publication or deployment that did not occur.

## Necessary assumptions and adaptations

- Servers are inventory records. Creating one never provisions infrastructure. Every chart/data indicator identifies simulation.
- ADMIN owns organization/user administration; DEVOPS owns operational resources and incidents; VIEWER reads business resources. Every user may update only safe own-profile fields.
- A team has many users/projects; a user has zero or one team so bootstrap is possible. All authenticated roles read all business resources; no unspecified tenant isolation is invented.
- UUID primary keys replace diagram integer IDs. User fullName becomes name. Environment's free-form name/type become one validated DEVELOPMENT/STAGING/PRODUCTION name. Other diagram renames/added audit fields are listed in `data-model.md`.
- Server resources use CPU cores and GiB; metrics use percent. Timestamps are UTC. Applications must remain within the same project as their selected server and environment.
- Threshold means strictly `>`. Recovery auto-resolves. Rule edits/deactivation resolve the prior active incident. Manual resolution during breach allows a new incident on the next sample. Resolved history is immutable.
- 30-day measurement retention and 1-168 hour queries are defaults; incident history is retained. Missing/stale samples display no data, not a healthy status.
- The selected deployment path is a local/institutional Linux VM. No billable resource is created. Existing VPS instructions are prepared without requiring a purchase; optional cloud free-tier comparison is out of the selected deployment scope.

## Traceability matrix

Paths identify responsible implementation areas. Exact entry points are maintained in `code-map.md`; test execution results must be recorded separately.

| ID | Requirement | Implementation / documentation | Verification |
| --- | --- | --- | --- |
| R01 | Required stack and reproducible installation | root package files/lock; `apps/web`, `apps/api`; `compose.yaml` | clean npm install, typecheck, builds, Compose validation |
| R02 | Login, JWT expiry, own profile | API auth/profile, web login/profile; `rbac.md` | login->cookie->protected page->persisted profile; expired/missing token |
| R03 | ADMIN/DEVOPS/VIEWER server-side permissions | API JWT/roles guards on all routes; role-aware web UI | direct requests for each role; VIEWER mutation 403; profile role escalation rejected |
| R04 | Password hashing, safe responses, login throttling | API user/auth DTOs, serialization and rate limiting | password never returned; generic invalid credentials; repeated login rate limit |
| R05 | Team CRUD and assignments | API teams/users/projects; organization web forms | admin assigns user/project; invalid FK rejected; nonadmin mutation denied |
| R06 | Project CRUD, environments, filters | API projects/environments; web organization | create dev/staging/prod, duplicate environment rejected, pagination/filter checks |
| R07 | Server inventory CRUD and filters | API servers; web servers/details | all fields/units, project/provider/region/status filters; invalid IP/resources rejected |
| R08 | Application CRUD with consistent relationships | API applications and parent update validation; web applications | valid association accepted; cross-project association/parent move rejected |
| R09 | Scheduled persisted simulated monitoring | API scheduled monitor and metric entity | wait interval; observe saved sample/UTC timestamp, no real cloud side effect |
| R10 | Bounded charts/history/availability | metric queries; server chart, monitoring UI | bounded time/limit input, empty period null, available sample calculation |
| R11 | Deterministic breach and recovery | API monitoring demo, web demo controls | inject 99 -> incident; repeated breach -> one active; inject 10 -> recovery |
| R12 | Configurable CPU/RAM rule thresholds/severity/enabled | API alert-rules; web rules | exact threshold boundary, disable/modify active rule, metric validation |
| R13 | Incident lifecycle and audit history | API evaluator/incidents; database partial unique index; web incidents | acknowledgment/resolution actor/time; manual resolution while high; duplicate race |
| R14 | Dashboard counts and consistent scope | API dashboard; web dashboard | compare persisted totals; project filter affects counts/utilization/incidents |
| R15 | Protected history and controlled deletion | API service checks, restrictive foreign keys; `data-model.md` | referenced delete returns conflict; incident audit remains; last admin protected |
| R16 | Professional responsive accessible UI | `apps/web` navigation/forms/tables/charts | browser login and required pages; keyboard labels, narrow viewport, errors/empty/success |
| R17 | Same-origin secure session | reverse proxy, API Origin enforcement, web relative API | valid/missing/foreign Origin, cookie flags, no Docker hostname in browser |
| R18 | Versioned migrations, repeatable seed/bootstrap | API database migrations/seeds, admin command | empty PostgreSQL migration, seed twice without duplicates, admin creation |
| R19 | Compose isolation, volume, health, restart/logs | Dockerfiles, `compose.yaml`, proxy, env examples | compose config/build/up; no published DB port; health/logs; stop/start retains data |
| R20 | VM and existing VPS operations | deployment/operations/troubleshooting docs, scripts | host/LAN access, port check, restart rehearsal, backup and isolated restore |
| R21 | Honest delivery and presentation | README, `acceptance.md`, demonstration script, `progress.md` | executed vs unexecuted checks separated; exact startup/accounts/costs/remaining steps |
| R22 | Efficient discovery and real delegation | `code-map.md`, ownership/progress records | targeted search; no unavailable Serena claim; actual specialist reports |

## Phases and completion gates

1. Analysis/design: approve consistent relationships, session model, permissions, API contract and file ownership. Deliver these five design documents and code map.
2. Foundation: one complete login/session/protected-page/API/PostgreSQL vertical slice; verify cookie and role guard.
3. Business modules: organization/inventory CRUD, filters and relationship checks with role enforcement.
4. Monitoring/alerts: periodic persistence, bounded charts, deterministic demo, concurrency-safe incidents and audited transitions.
5. Integration/acceptance: builds plus meaningful business/API/browser security workflows, recording actual executed results.
6. Containerization/demonstration: clean Compose startup/migration, restart persistence and operations rehearsal, then VM/VPS preparation as access permits.

Architecture owns `requirements.md`, `architecture.md`, `data-model.md`, `rbac.md`, `api-contract.md`. Backend owns `apps/api/**`; frontend owns `apps/web/**`; orchestrator owns root/shared configuration/lockfile and DevOps integration. QA owns cross-application acceptance work after integration. No two agents edit the same shared file concurrently. Detailed phase progress and final check status are maintained by the orchestrator.

