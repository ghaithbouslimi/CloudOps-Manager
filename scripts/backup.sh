#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
mkdir -p backups
target="${1:-backups/cloudops-$(date -u +%Y%m%dT%H%M%SZ).sql}"
if [[ -e "$target" ]]; then echo "Refusing to overwrite existing backup: $target" >&2; exit 1; fi
temporary="${target}.partial"
trap 'rm -f -- "$temporary"' EXIT
docker compose exec -T db sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-acl' > "$temporary"
test -s "$temporary"
mv -- "$temporary" "$target"
printf 'Backup written: %s\n' "$target"
