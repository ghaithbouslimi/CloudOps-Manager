# REST API contract

This document is the integration contract. The implementation and generated Swagger document must be checked against it during acceptance. All paths below include the `/api` prefix. Browser requests use relative paths; Docker service names are never browser API URLs.

## Conventions

JSON uses camelCase, UUID identifiers, ISO 8601 UTC timestamps, and finite numbers. Lists return `{ items: T[], total: number, page: number, limit: number }`; `page` defaults to 1 and `limit` to 20, with a maximum of 100. `q` is a case-insensitive name search. Ordering is stable with an ID tiebreaker. Unknown body fields are rejected. PATCH validates the resulting resource as well as individual supplied fields. Missing records return 404; invalid data 400; invalid session 401; insufficient role or invalid origin 403; relationship/deletion/transition conflicts 409. A success mutation returns the resulting resource; DELETE returns 204. Responses never contain password hashes, raw JWTs, database connection strings, or stack traces.

## Sessions and profile

| Method | Path | Body / result | Access |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | `{email,password}` -> safe User; sets HttpOnly session cookie | Public; rate limited |
| POST | `/api/auth/logout` | clears cookie | Authenticated |
| GET | `/api/auth/me` | safe User | Authenticated |
| PATCH | `/api/auth/me` | `{name?,password?}` -> safe User | Own profile |
| GET | `/api/health` | readiness result; 503 when unavailable | Public |

JWT has an expiration and a `sub` user ID. Cookie is HttpOnly, SameSite=Strict, Path=/; Secure is enabled for HTTPS deployments. Every mutation, including login, requires `Origin` exactly equal to configured `APP_ORIGIN`. Non-browser clients explicitly send this header too. No public registration exists. Database lookup on protected requests obtains the current role so role changes and removed users take effect without waiting for JWT expiration. Updating a profile cannot update email, role, or team assignment. The initial admin is created by a dedicated CLI command.

## Resources and fields

Unless marked optional, create fields are required. PATCH accepts a nonempty subset of create fields; immutable IDs/timestamps and derived fields cannot be assigned.

| Collection | Create / mutable fields | Read-only fields / enums |
| --- | --- | --- |
| `users` | `name`, `email`, `password`, `role`, optional nullable `teamId` | `id`, `createdAt`; role `ADMIN`, `DEVOPS`, `VIEWER`; password write only |
| `teams` | `name`, optional `description` | `id` |
| `projects` | `name`, optional `description`, `teamId` | `id` |
| `environments` | `name`, `projectId` | `id`; name `DEVELOPMENT`, `STAGING`, `PRODUCTION` |
| `servers` | `name`, `provider`, `region`, `cpuCores`, `ramGb`, `storageGb`, `ipAddress`, `status`, `projectId` | `id`, `createdAt`; status `RUNNING`, `STOPPED`, `MAINTENANCE` |
| `applications` | `name`, `version`, `status`, `serverId`, `environmentId` | `id`; status `RUNNING`, `STOPPED`, `DEPLOYING` |
| `alert-rules` | `name`, `serverId`, `metric`, `threshold`, `severity`, `enabled` | `id`; metric `CPU`, `RAM`; severity `INFO`, `WARNING`, `CRITICAL` |

Each collection provides GET and POST on `/api/{collection}`, and GET, PATCH, DELETE on `/api/{collection}/:id`. Resource responses contain the listed scalar IDs; related labels may be included additionally. Frontend joins use IDs and do not depend on TypeORM entity classes.

Names are trimmed, nonempty and bounded (120 characters recommended); descriptions are bounded to 2,000 characters. Emails are normalized to lowercase and unique. Passwords require at least 12 characters and bounded length. `cpuCores` is a positive integer; RAM and storage use positive GiB values (`ramGb`/`storageGb` labels must say GiB); IP addresses must be valid IPv4 or IPv6. Threshold percentages range from 0 through 100. There is one environment of each name per project. Application server and environment must belong to the same project, including after parent updates.

Organization mutations (`users`, `teams`, `projects`, `environments`) require ADMIN. Operational mutations (`servers`, `applications`, `alert-rules`) require ADMIN or DEVOPS. All authenticated users read business resources; only ADMIN reads user administration endpoints.

List filters in addition to page/limit/q:

| Resource | Filters |
| --- | --- |
| users | `role`, `teamId` |
| projects | `teamId` |
| environments | `projectId` |
| servers | `projectId`, `provider`, `region`, `status` |
| applications | `serverId`, `environmentId`, `status` |
| alert-rules | `serverId`, `enabled` |
| alerts | `projectId`, `serverId`, `status`, `severity`; q searches incident message |

Deletion is restricted when referenced. In particular, rules with any incident history and servers with applications/rules/metrics/incidents cannot be deleted. Disable a rule or mark a server STOPPED instead. User deletion is restricted if incident actor references exist; an admin cannot delete their own account or remove the last admin. Team/project/environment updates must not invalidate existing associations.

## Monitoring

`GET /api/servers/:id/metrics?hours=24&limit=240` returns:

```ts
{
  items: Metric[]; total: number; page: 1; limit: number;
  availabilityPercent: number | null;
  latest: Metric | null;
  simulated: true;
}
type Metric = {
  id: string; serverId: string; cpuPercent: number; ramPercent: number;
  available: boolean; recordedAt: string;
};
```

`hours` is bounded from 1 to 168, with no unbounded history query. Metrics are chronological. `limit` is bounded to 1,000; availability is calculated across all samples in the selected period, not just returned chart points. `total` counts samples in the bounded window. Latest is the most recent sample for that server. An empty period has availabilityPercent=null. UI must display "Simulated data", units, selected time range, and a no-data state. Samples are retained for a configurable period, default 30 days, while incident history remains retained.

`POST /api/monitoring/demo` body `{serverId,phase:"BREACH"|"RECOVERY"}` requires ADMIN or DEVOPS and inserts a deterministic sample through the same alert evaluation path as the scheduled job. BREACH uses CPU/RAM=99, RECOVERY=10; choose a demonstration threshold between 10 and 99. Result `{metric:Metric}`. This simulates data and does not connect to or provision a real machine.

## Incidents

`GET /api/alerts` uses the list envelope and filters above. `GET /api/alerts/:id` returns:

```ts
type Alert = {
  id: string; ruleId: string; serverId: string;
  status: "OPEN"|"ACKNOWLEDGED"|"RESOLVED";
  severity: "INFO"|"WARNING"|"CRITICAL";
  message: string; value: number; threshold: number;
  openedAt: string;
  acknowledgedAt: string|null; acknowledgedById: string|null;
  resolvedAt: string|null; resolvedById: string|null;
  resolutionReason: string|null;
};
```

`POST /api/alerts/:id/acknowledge` accepts no business body and transitions OPEN to ACKNOWLEDGED, recording current user and timestamp. `POST /api/alerts/:id/resolve` transitions OPEN or ACKNOWLEDGED to RESOLVED with reason MANUAL and actor/time. Both require ADMIN or DEVOPS. Repeating an already completed transition may return the unchanged incident; invalid backward transitions return 409. Alerts cannot be deleted or edited through generic CRUD.

Threshold comparison is strictly `value > threshold`. A partial database unique index ensures one OPEN/ACKNOWLEDGED alert per rule. Recovery (`value <= threshold`) resolves the active incident with reason RECOVERY, null system actor, and timestamp. Manual resolution while the value remains high permits a new incident at the next sample. Changing a rule resolves its active incident with reason RULE_CHANGED; disabling it uses RULE_DISABLED. Severity and threshold in old incidents are immutable snapshots. Evaluation and metric insertion run in one serialized database transaction.

## Dashboard

`GET /api/dashboard?projectId=<uuid>` returns persisted totals, scoped consistently to an optional project:

```ts
{
 counts:{projects:number,servers:number,applications:number,
         available:number,unavailable:number,noData:number};
 activeAlerts:{INFO:number,WARNING:number,CRITICAL:number};
 recentIncidents:Alert[];
 utilization:{serverId:string,name:string,cpuPercent:number|null,
              ramPercent:number|null,recordedAt:string|null}[];
 simulated:true;
}
```

Active means OPEN or ACKNOWLEDGED. Each server is classified by its latest sample: available=true, available=false, or no data. A missing or stale sample (older than `max(3 * MONITORING_INTERVAL_MS, 60000)` milliseconds) counts as no data. `available + unavailable + noData = servers`. Utilization and recent incidents use the same project scope as totals. The historical availability percentage is a separate sample-based measure and must not be confused with these current-status counters.

