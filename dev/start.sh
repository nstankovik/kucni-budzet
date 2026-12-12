#!/usr/bin/env bash
set -euo pipefail
. "$(dirname "$0")/env.sh"
mkdir -p "$LOGS"
pg_ctlcluster 16 main start </dev/null >/dev/null 2>&1 || true
bash "$DEV_DIR/stop.sh" >/dev/null 2>&1 || true

PGRST_DB_URI="postgres://authenticator:${AUTHENTICATOR_PASSWORD}@127.0.0.1:5432/${DB}" \
PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$JWT_SECRET" \
PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT=3000 PGRST_DB_CHANNEL_ENABLED=true \
  nohup "$BIN/postgrest" </dev/null >"$LOGS/postgrest.log" 2>&1 & echo $! > "$LOGS/postgrest.pid"

auth_env
(cd "$BIN" && exec ./auth) </dev/null >"$LOGS/auth.log" 2>&1 & echo $! > "$LOGS/auth.pid"

nohup node "$DEV_DIR/gateway.mjs" </dev/null >"$LOGS/gateway.log" 2>&1 & echo $! > "$LOGS/gateway.pid"

for i in $(seq 1 60); do
  if curl -fs -o /dev/null http://127.0.0.1:9999/health && curl -fs -o /dev/null http://127.0.0.1:3000/ \
     && curl -fs -o /dev/null http://127.0.0.1:54321/; then exit 0; fi
  sleep 0.5
done
echo "Servisi se nisu podigli; vidi $LOGS" >&2; exit 1
