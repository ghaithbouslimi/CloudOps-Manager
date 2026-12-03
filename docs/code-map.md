# Code map

Read the relevant section before editing; verify current source at the listed paths. No Serena symbol tool is configured in this environment; use targeted `rg` searches. Exclude node_modules, dist, .next, coverage, .env, and lockfiles from routine searches.

| Area | Entry points and responsibilities |
| --- | --- |
| Contract | `docs/api-contract.md`: routes, DTOs, envelopes, lifecycle; `docs/rbac.md`: permissions |
| Requirements | `docs/requirements.md`: assignment mapping, assumptions and phase gates |
| Backend | `apps/api/src/main.ts`: bootstrap, migrations and HTTP security; `apps/api/src/modules/`: controllers, validation, authentication, resources and simulator |
| OpenAPI | `apps/api/src/openapi.ts`: resource-specific public request/response schemas; live `/api/docs` and `/api/docs-json` |
| Database | `apps/api/src/database/entities.ts`, `data-source.ts`, `migrations/`: PostgreSQL schema; `seeds/`: repeatable fixtures and initial administrator |
| Frontend | `apps/web/app/`: App Router entry points; `apps/web/components/`: session, navigation and business screens; `apps/web/lib/`: API contracts/client/configuration |
| Deployment | `compose.yaml`, `apps/{api,web}/Dockerfile`, `infra/proxy/nginx.conf`, `.env.example` |
| Operations | `scripts/setup.mjs`: local secrets; `scripts/check-port.mjs`: port availability; `scripts/backup.sh`, `restore.sh`: safe snapshot and separate-database restore; deployment instructions in `docs/` |
| Verification | `apps/api/test/`: business rules; `tests/e2e/`: API and browser journeys; `playwright.config.ts`; `docs/acceptance.md`: executed evidence and pending checks |
| CI | `.github/workflows/ci.yml`: PostgreSQL-backed static, unit, production build and browser checks; prepared but not remotely executed |

Root `package-lock.json` is owned by the lead integrator. Architecture, backend, frontend and QA have separate file ownership. API changes must update this map and the contract when relevant.
