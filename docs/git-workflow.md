# Git workflow and CI

## Branching model

`main` is the stable branch: it always builds, passes CI, and is what gets deployed. Nobody commits directly to `main`; every change goes through a short-lived branch and a pull request.

| Branch prefix | Use | Example |
| --- | --- | --- |
| `feature/` | new functionality | `feature/alert-export` |
| `fix/` | bug fix | `fix/incident-table-alignment` |
| `design/` | visual / UX work | `design/midnight-aurora` |
| `ops/` | infrastructure, deployment, CI, runbooks | `ops/vm-deployment-docs` |
| `docs/` | documentation only | `docs/presentation-script` |

## Lifecycle of a change

```bash
git switch main && git pull --ff-only          # start from the latest main
git switch -c feature/short-description        # one branch per change
# ...edit, then commit small, focused commits with clear messages
git push -u origin feature/short-description
```

1. Open a pull request into `main` on GitHub and describe what changed and how it was checked.
2. CI (`.github/workflows/ci.yml`) runs automatically on the push and on the pull request.
3. A teammate reviews. Merge only when CI is green and the review is approved.
4. Delete the branch after merging.
5. Deployment to the VM stays a deliberate manual step ([vm-runbook.md](vm-runbook.md), section 6).

Real history: `design/midnight-aurora` was pushed, CI passed on the branch, it was merged into `main`, and CI passed again on `main`.

## What CI does

Workflow `verify`, triggered on every `push` and `pull_request`, on a fresh Ubuntu runner with a throwaway PostgreSQL 17 service:

1. `npm ci` (locked dependencies), `npm run setup` (ephemeral secrets)
2. lint, typecheck, unit tests, production build of API and web
3. database seed twice (proves it is repeatable)
4. starts the built API and web, then runs the Playwright end-to-end journeys
5. `docker compose config --quiet` (Compose file validity)

CI **builds and tests only**. It never deploys and holds no production secrets. Results: GitHub → Actions tab.

## Configuration and secrets

- All configuration lives in environment variables. `.env.example` documents every variable with placeholders and is committed.
- `.env` holds real values, is created per environment (`npm run setup` or `scripts/setup-env.sh`), has mode 600, and is ignored by Git. Never commit or screenshot it.
- Each environment (developer laptop, VM, CI) has its own independent secrets.

## Commit hygiene

- Stage specific files (`git add path/...`), never blanket-add generated output or `.env`.
- Check `git status` and `git diff --staged` before committing.
- Imperative, descriptive messages: "Add VM runbook", "Fix incident table alignment".
