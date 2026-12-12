#!/usr/bin/env bash
# Zaustavlja servise mini Supabase-a po zapisanom PID-u i po portu (3000 PostgREST, 9999 Auth, 54321 gateway).
. "$(dirname "$0")/env.sh"
for s in gateway auth postgrest; do
  pidfile="${LOGS:?}/${s:?}.pid"
  if [ -f "$pidfile" ]; then kill "$(cat "$pidfile")" 2>/dev/null; rm -f "$pidfile"; fi
done
fuser -k -n tcp 3000 9999 54321 >/dev/null 2>&1
exit 0
