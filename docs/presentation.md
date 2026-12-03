# Eight-minute presentation

Rehearse with the real Compose/VM URL. Keep role passwords private. Prepare a RUNNING server with enabled CPU85 rule and a terminal showing `docker compose ps`. State actual evidence from acceptance.md.

| Time | Action and explanation |
| --- | --- |
| 0:00-0:45 | Show dashboard/architecture: Next.js interface, NestJS business/security rules, PostgreSQL persistence and one Docker reverse proxy. Server records do not provision real machines. |
| 0:45-1:30 | Admin creates Viewer, team, project and environment. Explain roles, HttpOnly expiring JWT cookie, Origin protection and password hashing. |
| 1:30-2:30 | DevOps registers server with provider/region/cores/RAM/storage GiB/IP, then application with matching project environment. Explain cross-project validation. |
| 2:30-3:30 | Open monitoring: Simulated data, CPU/RAM percentages, historical period, availability and latest timestamp. NestJS persists scheduled samples; no data differs from available. |
| 3:30-4:45 | Trigger breach99 twice for CPU85 rule: one active incident. Explain transaction locking and partial unique index. Acknowledge and show actor/time. Resolve manually; another high sample may open a new incident. |
| 4:45-5:30 | Trigger recovery10: active incident resolves automatically and history remains. Show severity totals and dashboard project filter with persisted data. Explain strict > comparison. |
| 5:30-6:15 | Viewer browses resources/charts. Show executed direct API403 test from acceptance report; server enforcement is authoritative. Own profile allows name/password without role elevation. |
| 6:15-7:15 | Show healthy containers; normal down/up, then same known incident/counters. Explain named volume, migrations, logs, backup and restore into separate database. Allow extra startup time if needed. |
| 7:15-8:00 | Show README/test report/deployment guide. State executed checks and limitations candidly. Local/institutional VM has no new hosting subscription; LAN access differs from public deployment. Existing VPS may avoid extra spend. Give only a verified real URL. |

If a live action fails, show its diagnostic: health, service logs, Origin, database readiness or simulator error. Keep a tested previous release and backup available. Do not project `.env`, passwords, tokens or user hashes.
