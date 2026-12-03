# Data model

The academic class diagram on page 3 is the reference. It has Team 1 -> many User and Project; Project 1 -> many Environment and Server; Environment and Server each 1 -> many Application; Server 1 -> many Metric and AlertRule; AlertRule 1 -> many Alert. Those relationships are retained. Entity identifiers use UUIDs instead of diagram integers. UTC `timestamptz` replaces unspecified Date types.

```mermaid
erDiagram
    TEAM ||--o{ USER : contains
    TEAM ||--o{ PROJECT : manages
    PROJECT ||--o{ ENVIRONMENT : defines
    PROJECT ||--o{ SERVER : registers
    ENVIRONMENT ||--o{ APPLICATION : groups
    SERVER ||--o{ APPLICATION : hosts
    SERVER ||--o{ METRIC : measures
    SERVER ||--o{ ALERT_RULE : configures
    ALERT_RULE ||--o{ ALERT : triggers
    USER o|--o{ ALERT : acknowledges
    USER o|--o{ ALERT : resolves
```

For bootstrap convenience a User may initially have no team; a user belongs to at most one team. Team assignment is administrative metadata, not tenant isolation. A Project must have a Team. An Application's Environment and Server must reference the same Project. This must remain true when server or environment projects change; reject incompatible parent changes instead of silently moving dependent applications.

| Entity | Fields and meaning |
| --- | --- |
| User | id, name, normalized unique email, passwordHash, role, nullable teamId, createdAt |
| Team | id, name, description |
| Project | id, name, description, teamId |
| Environment | id, name, projectId; name restricted to DEVELOPMENT/STAGING/PRODUCTION; unique (projectId,name) |
| Server | id, name, provider, region, cpuCores, ramGb, storageGb, ipAddress, status, projectId, createdAt |
| Application | id, name, version, status, serverId, environmentId |
| Metric | id, serverId, cpuPercent, ramPercent, available, recordedAt |
| AlertRule | id, name, serverId, metric, threshold, severity, enabled |
| Alert | id, ruleId, serverId, status, severity, message, value, threshold, openedAt, acknowledgedAt/ById, resolvedAt/ById, resolutionReason |

Diagram names adapted for clarity: User.fullName -> name; password -> passwordHash; Server.cpu/ram/storage/ip -> cpuCores/ramGb/storageGb/ipAddress; Metric.cpuUsage/ramUsage/isUp/timestamp -> cpuPercent/ramPercent/available/recordedAt; AlertRule.metricType -> metric; Alert.createdAt -> openedAt. The diagram's Environment.name and free-form type are represented by one validated environment kind (`name`) to keep the three required environments unambiguous. AlertRule adds a name and enabled flag, while Alert adds snapshots and transition audit fields required by the implementation prompt. No cloud credentials are stored.

`cpuCores` is a positive integer. RAM and storage are positive GiB despite the concise JSON suffix Gb; the UI must label GiB. Metric CPU/RAM and threshold are numeric percentages constrained to 0..100. All enum values have database and DTO validation. Password hashes are excluded from ordinary selection/serialization. Foreign keys and indexes support all parent associations and bounded query filters. An index on `(serverId,recordedAt)` supports chart reads and retention. A partial unique index on `ruleId` where status is OPEN or ACKNOWLEDGED prevents duplicate active incidents, even if two evaluations race. User email uniqueness uses normalized lowercase values.

## History and lifecycle

Measurements are retained for a configurable period, default 30 days. Incident history is retained indefinitely until an explicit future archival workflow is introduced. An Alert snapshots severity, threshold and measured value at creation. Acknowledgment and resolution store the actor ID and UTC time. System recovery has a null actor and an explicit RECOVERY reason; timestamps distinguish it from an untouched incident.

```mermaid
stateDiagram-v2
    [*] --> OPEN: enabled rule and value > threshold
    OPEN --> ACKNOWLEDGED: operator acknowledges
    OPEN --> RESOLVED: operator resolves or recovery
    ACKNOWLEDGED --> RESOLVED: operator resolves or recovery
    OPEN --> RESOLVED: rule changed or disabled
    ACKNOWLEDGED --> RESOLVED: rule changed or disabled
    RESOLVED --> [*]
```

Comparison is strictly greater than. Recovery occurs at or below threshold and auto-resolves. Manual resolution during an ongoing breach allows a new incident on the next sample. Rule edits resolve the old active incident with RULE_CHANGED, and disabling resolves with RULE_DISABLED. A resolved incident never reopens or loses its audit fields. Repeated bad samples keep one active incident. Simulator executions and deterministic demo writes share a database serialization mechanism and transaction boundaries; an in-process overlap flag alone is insufficient across processes.

## Deletion policies

Foreign keys default to RESTRICT. Delete an empty Team, Project or Environment only when it has no dependent resources. Delete an Application only as an explicit authorized operation. Delete a Server only when applications, rules, metrics and incidents do not reference it; otherwise set STOPPED. Delete an AlertRule only when no history references it; disable it otherwise. Users referenced in incident audit history cannot be deleted. Protect the last admin and own-account deletion. Alerts have no public deletion operation. Metric retention deletes only expired samples and never cascades to incidents. A rejected deletion returns an understandable 409 response.

Versioned TypeORM migrations are the schema authority. `synchronize` remains false in production. Migration and repeatable seed execution are separate; seed data must not overwrite operator passwords or create duplicate business resources on subsequent runs.

