# Architecture and decisions

CloudOps Manager is one application with a Next.js App Router frontend, a modular NestJS REST backend and PostgreSQL persistence. Business rules and authorization live in NestJS. The browser never talks to PostgreSQL and never receives Docker-only hostnames.

```mermaid
flowchart LR
    B[Browser] -->|HTTP 8088 or HTTPS| P[Reverse proxy]
    P -->|/| W[Next.js web :3000]
    P -->|/api| A[NestJS API :3001]
    A --> D[(PostgreSQL :5432)]
    A --> S[Scheduled simulated monitoring]
    S -->|transactional sample and alert evaluation| D
    D --- V[Named persistent volume]
```

Only the reverse proxy publishes a host port. API/database use private Compose networking; PostgreSQL has no published deployment port. Browser fetches use `/api/...` at the page's origin. The proxy preserves that prefix to NestJS. Local non-container development uses a Next.js rewrite to the private API URL, preserving the same browser-facing relative contract. `http://api:3001` is a Docker-internal address only.

## Decisions

| Decision | Reason and consequence |
| --- | --- |
| PostgreSQL | Required-compatible relational store, robust transactions, partial unique indexes for active incidents, readily available Linux/Docker tools. No paid provider dependency. |
| Modular monolith | Matches the student scope; one API owns validation, authorization, monitoring and alerts. No Redis, Kafka, Kubernetes or microservices are needed. |
| Node 24, Next 16, Nest 11, TypeORM 0.3 | One Node runtime for tooling/containers. Root package lock pins exact resolved releases. Nest 11 avoids an unnecessary newer-major migration while maintaining compatibility; see root installation validation for actual installed versions/checks. |
| JWT in HttpOnly cookie | Browser JavaScript cannot read the token. Exact Origin checks and SameSite=Strict protect unsafe actions, while HTTPS enables Secure. An expiration bounds sessions. Current database role lookup prevents stale privileges. |
| One same-origin entry point | Avoids browser CORS complications and accidental internal-DNS URLs. Proxy must preserve auth cookies and Origin; server secrets remain in API env only. |
| Global reads for authenticated roles | Diagram models roles and organization, without per-team tenancy. Team assignment organizes users/projects; it does not hide records. |
| Simulated scheduled metrics | Explicitly permitted in assignment. No network polling, cloud provisioning, provider APIs or cloud charges. All measurement UI says "Simulated data". |
| Transactional incident evaluation | Serialized metric writes/evaluation plus partial unique index prevent overlapping executions and duplicate active incidents. |
| Restrictive deletion | Protects incident history and prevents hidden cascading loss; disable resources instead when history exists. |

Official compatibility references: [Next installation](https://nextjs.org/docs/app/getting-started/installation), [Nest version compatibility](https://docs.nestjs.com/faq/versions), [TypeORM migrations](https://typeorm.io/docs/advanced-topics/migrations/). Version selection must be confirmed by installation/build checks, not inferred from documentation alone.

## Module responsibilities

API concerns are authentication/profile, users/RBAC, organization (teams/projects/environments), inventory (servers/applications), monitoring and alert lifecycle, dashboard aggregation, database migrations/seeding and health. Shared validation and guards enforce a consistent policy. The frontend uses scalar REST contracts, never imports entities, and handles session loss, loading, errors, empty lists, confirmation, pagination and accessible forms. `api-contract.md` fixes request/response shapes; `data-model.md` fixes relationships; `rbac.md` fixes authorization.

## Simulator and availability

The configurable interval controls a NestJS scheduled job. RUNNING servers generate simulated CPU/RAM and availability; stopped servers produce unavailable samples. Persist samples and evaluate enabled rules atomically. A deterministic action injects CPU/RAM 99 for a breach and 10 for recovery through the same code path. Demonstration rules should have a threshold strictly between those values. History endpoints restrict time periods and returned chart points. Scheduled retention removes only old measurements.

Historical availability is `100 * availableSamples / totalSamples` in the selected period, or null when no samples exist. Current dashboard status uses the latest server measurement. Missing or older than `max(3 * interval, 60000)` milliseconds is no data. Current counts and historical availability are deliberately different measures and must be labelled clearly.

## Deployment and operational boundaries

Compose is the primary path. API runs versioned migrations before becoming ready. Health checks, restart policies, graceful shutdown and a named database volume support a presentation restart. Root environment configuration is ignored by Git; examples contain no usable secrets. Bootstrap/admin and seed commands are explicit. Backup/restore operate only on this project's database. Normal `compose down` retains the volume; destructive volume removal must be a separate documented action.

The default demonstration is a local or institutional Linux VM with no additional hosting fee. LAN/host reachability is separate from public Internet reachability. An already rented VPS may avoid additional expenditure but is not free hosting. Inspect any existing VPS resources/ports before touching it, preserve other workloads, and use HTTPS for public access. No new paid resources or cloud subscriptions are authorized. Optional cloud free tiers are not necessary to satisfy the selected VM demonstration and are not promised.

## Integration risks and verification gates

1. Cookie/origin settings must agree with the actual public URL, including forwarded scheme and port. Test both invalid Origin and valid same-origin login.
2. Parent reassignment must preserve application project consistency. Test both application mutation and changing parent associations.
3. Metric insertion, scheduler and demo injection must use the same serialized evaluator. Test repeated breach, acknowledgment, manual resolution, recovery and rule edits.
4. Dashboard filters must scope counts, chart points and incidents identically; verify totals against API/database records.
5. A successful TypeScript build does not verify PostgreSQL migrations, browser cookies, Docker networking or persistence. Record each executed check separately in the acceptance report.
6. Docker engine and remote credentials may be unavailable. Complete source and feasible local checks, then provide exact remaining container/VM commands without inventing a deployment URL.
