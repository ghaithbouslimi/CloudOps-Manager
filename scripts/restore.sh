#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
backup="${1:?Usage: bash scripts/restore.sh BACKUP.sql cloudops_restore_UNIQUE_NAME}"
target="${2:?A new cloudops_restore_ database name is required}"
[[ -f "$backup" ]] || { echo 'Backup does not exist' >&2; exit 1; }
[[ "$target" =~ ^cloudops_restore_[a-z0-9_]{1,40}$ ]] || { echo 'Target must match cloudops_restore_[a-z0-9_], with a suffix of 1-40 characters' >&2; exit 1; }
# createdb fails if the destination already exists. No database is dropped or overwritten.
docker compose exec -T db sh -c 'exec createdb -U "$POSTGRES_USER" -- "$1"' sh "$target"
docker compose exec -T db sh -c 'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1"' sh "$target" < "$backup"
printf 'Restored into new database %s. Original database is unchanged.\n' "$target"
printf 'Validate it before changing POSTGRES_DB in .env; see docs/operations.md.\n'
