# Operations, backup, restore and rollback

Run from the directory containing `compose.yaml`. Commands act on the project named by `.env`; keep COMPOSE_PROJECT_NAME stable to retain the same networks and volume. No global Docker cleanup is needed.

## Startup and accounts

```bash
npm ci
npm run setup
node --env-file=.env scripts/check-port.mjs
docker compose config --quiet
docker compose up -d --build --wait
docker compose exec -T api node apps/api/dist/database/seeds/seed.js
docker compose logs --tail=100 api web proxy db
# Normal shutdown retains PostgreSQL data:
docker compose down
docker compose up -d --wait
```

Versioned TypeORM migrations run before API readiness; synchronize is disabled. Investigate migration failures rather than enabling synchronization. Database data lives in the project's named postgres_data volume. `down --volumes` irreversibly removes project data and is excluded from normal operation.

For a dedicated initial administrator instead of demo seed, avoid putting a password in history:

```bash
read -r -p 'Admin email: ' ADMIN_EMAIL
read -r -s -p 'Admin password (12+ characters): ' ADMIN_PASSWORD
printf '\n'
export ADMIN_EMAIL ADMIN_PASSWORD
docker compose exec -T -e ADMIN_EMAIL -e ADMIN_PASSWORD api node apps/api/dist/database/seeds/create-admin.js
unset ADMIN_EMAIL ADMIN_PASSWORD
```

ADMIN_NAME is optional. Creation refuses an existing email. Demo seed reads DEMO_*_PASSWORD from `.env` and preserves existing passwords. Editing `.env` does not reset accounts; use administrator user management or own profile to change a password.

## Backup

On Linux/macOS, WSL or Git Bash:

```bash
bash scripts/backup.sh
```

The script writes a plain SQL pg_dump into ignored backups/, restricts permissions, refuses overwrite, and renames a partial file only after success. PostgreSQL supplies a consistent snapshot including schema, migrations and records. Retain the corresponding source release and securely store `.env` separately. Copy backups off the VM; dumps contain sensitive password hashes and incident data and must not enter Git. Plain SQL avoids PowerShell 5 binary-redirection corruption.

## Restore rehearsal without overwriting data

```bash
bash scripts/restore.sh backups/CHOSEN_BACKUP.sql cloudops_restore_rehearsal_20261116
docker compose exec -T db sh -c 'psql -X -U "$POSTGRES_USER" -d cloudops_restore_rehearsal_20261116 -c "SELECT count(*) AS users FROM users; SELECT count(*) AS servers FROM servers; SELECT count(*) AS incidents FROM alerts;"'
```

Use a new suffix each time. The script creates a new database and refuses an existing destination; it never drops the active database. A failed restore leaves its partial destination for diagnosis. Compare counts, sample records and migration history with the backup.

A real recovery selects older data and loses changes made after the chosen backup. Obtain the data owner's approval for that cutover. After approval:

1. Take a fresh backup and record the old POSTGRES_DB and source release.
2. Stop writers with `docker compose stop proxy web api`.
3. Set POSTGRES_DB in `.env` to the new verified restore database.
4. Run `docker compose up -d --force-recreate --wait db api web proxy` and verify login, totals and history.
5. For rollback, stop the same services, restore the old POSTGRES_DB value and repeat the previous command.

Both databases stay in the volume. Changing PostgreSQL image environment variables on an initialized volume does not create a database; the restore script creates the destination explicitly. Removing old databases is a separate irreversible action.

## Releases and rollback

Before updating, record the current commit/tag and image IDs (`docker compose images`), save a backup and retain the previous source/.env securely. Test the new release against a restored database. Build and start with `docker compose up -d --build --wait`. Recreate this project's proxy after replacing API/web containers so nginx resolves current Docker addresses: `docker compose up -d --force-recreate proxy`.

Rollback code by restoring the previous source release and rebuilding/restarting this project only. Code rollback does not revert schema changes. For an incompatible schema, restore the pre-upgrade backup to a new database and use the verified cutover above. Do not run destructive down migrations automatically.

## Complete restart rehearsal

Record counts and a known incident ID; back up; restore to a new database and compare; perform normal down/up; confirm the same incident remains and all three roles can log in. Repeat host-browser access after a VM restart before presenting. Record outcomes in acceptance.md and inspect timestamped logs/health. Remove old dumps only deliberately within this project's backup directory.

Default simulated sampling is every 15 seconds, configured by MONITORING_INTERVAL_MS. Default metric retention is 30 days, configured by METRIC_RETENTION_DAYS. Incident history remains. Simulator errors are logged and retried next interval; no samples must be shown as no data. Docker logs are rotated in Compose.
