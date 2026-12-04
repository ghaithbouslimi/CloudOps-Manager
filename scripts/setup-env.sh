#!/usr/bin/env bash
# Create .env from .env.example with independent random secrets, without Node.js.
# Bash equivalent of `npm run setup` (scripts/setup.mjs) for servers and VMs.
#
# Usage:  ./scripts/setup-env.sh [APP_ORIGIN]
#   APP_ORIGIN  exact browser origin, e.g. http://localhost:8089 when a VM port
#               forward maps host 8089 to guest 8088. Default: http://localhost:8088
#
# An existing .env is never overwritten (same rule as setup.mjs).
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -e .env ]; then
  echo ".env already exists; preserved."
  exit 0
fi
command -v openssl >/dev/null || { echo "openssl is required" >&2; exit 1; }

origin="${1:-http://localhost:8088}"
case "$origin" in
  http://*|https://*) ;;
  *) echo "APP_ORIGIN must start with http:// or https:// (got: $origin)" >&2; exit 1 ;;
esac
origin="${origin%/}"

secret() { openssl rand -hex 24; }
db="$(secret)"

umask 077
sed -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$db/" \
    -e "s#^DATABASE_URL=.*#DATABASE_URL=postgresql://cloudops:$db@127.0.0.1:5432/cloudops#" \
    -e "s/^JWT_SECRET=.*/JWT_SECRET=$(secret)/" \
    -e "s#^APP_ORIGIN=.*#APP_ORIGIN=$origin#" \
    -e "s/^DEMO_ADMIN_PASSWORD=.*/DEMO_ADMIN_PASSWORD=$(secret)/" \
    -e "s/^DEMO_DEVOPS_PASSWORD=.*/DEMO_DEVOPS_PASSWORD=$(secret)/" \
    -e "s/^DEMO_VIEWER_PASSWORD=.*/DEMO_VIEWER_PASSWORD=$(secret)/" \
    .env.example > .env

if grep -q REPLACE_WITH .env; then
  rm -f .env
  echo "Placeholder values remained; .env was not created." >&2
  exit 1
fi
echo "Created .env (mode 600) with random secrets and APP_ORIGIN=$origin. Read it locally to sign in."
