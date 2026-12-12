#!/usr/bin/env bash
# Postavlja lokalni "mini Supabase" od nule. PAŽNJA: briše lokalnu razvojnu bazu.
set -euo pipefail
. "$(dirname "$0")/env.sh"
mkdir -p "$BIN" "$LOGS"

if [ ! -x "$BIN/postgrest" ]; then
  curl -fsSL -o /tmp/postgrest.tar.xz https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-linux-static-x64.tar.xz
  tar xJf /tmp/postgrest.tar.xz -C "$BIN"
fi
if [ ! -x "$BIN/auth" ]; then
  curl -fsSL -o /tmp/auth.tar.gz https://github.com/supabase/auth/releases/download/v2.199.0/auth-v2.199.0-x86.tar.gz
  tar xzf /tmp/auth.tar.gz -C "$BIN"
fi

if [ ! -f "$DEV_DIR/.env.local" ]; then
  node "$DEV_DIR/make-env.mjs" > "$DEV_DIR/.env.local"
  set -a; . "$DEV_DIR/.env.local"; set +a
fi

bash "$DEV_DIR/stop.sh" >/dev/null 2>&1 || true
pg_ctlcluster 16 main start </dev/null >/dev/null 2>&1 || true
for i in $(seq 1 30); do pg_isready -q -h 127.0.0.1 && break; sleep 0.5; done

psql_su -c "drop database if exists $DB with (force)"
for r in authenticator supabase_auth_admin anon authenticated service_role; do
  psql_su -c "drop role if exists $r"
done
psql_su -c "create database $DB"
echo "alter role postgres password :'pg_password'" | psql_su -v pg_password="$PG_PASSWORD"
psql_su -d $DB -v authenticator_password="$AUTHENTICATOR_PASSWORD" -v auth_admin_password="$AUTH_ADMIN_PASSWORD" -f "$DEV_DIR/roles.sql"

auth_env
(cd "$BIN" && ./auth migrate >"$LOGS/auth-migrate.log" 2>&1)

shopt -s nullglob
for f in "$ROOT_DIR"/supabase/migrations/0*.sql; do psql_su -d $DB -f "$f"; done
if [ -f "$DEV_DIR/seed.local.sql" ]; then psql_su -d $DB -f "$DEV_DIR/seed.local.sql"; fi

bash "$DEV_DIR/start.sh"
node "$DEV_DIR/seed-users.mjs"
echo "mini Supabase spreman: http://localhost:54321"
