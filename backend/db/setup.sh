#!/usr/bin/env bash
# One-time setup: creates the app's PostgreSQL role and databases using the
# credentials in backend/.env. Needs the postgres superuser, so it uses sudo.
#   bash db/setup.sh
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] || { echo "backend/.env not found. Copy .env.example to .env first." >&2; exit 1; }
# Read without exporting, so psql below connects as postgres over the local socket.
. ./.env

: "${PGUSER:?PGUSER missing in .env}"
: "${PGPASSWORD:?PGPASSWORD missing in .env}"
: "${PGDATABASE:?PGDATABASE missing in .env}"

# Values are passed as psql variables, and :'x' / :"x" quote them safely.
sudo -u postgres psql -v ON_ERROR_STOP=1 \
  -v user="$PGUSER" -v pass="$PGPASSWORD" -v db="$PGDATABASE" -v testdb="${PGDATABASE}_test" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'user', :'pass')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'user') \gexec
SELECT format('ALTER ROLE %I PASSWORD %L', :'user', :'pass') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'db', :'user')
 WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'testdb', :'user')
 WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'testdb') \gexec
SQL

echo "Ready: role \"$PGUSER\", databases \"$PGDATABASE\" and \"${PGDATABASE}_test\". Tables are created when the API starts."
