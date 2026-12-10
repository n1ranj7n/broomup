#!/usr/bin/env bash
# Spins up a throwaway local Postgres 16, applies Supabase stubs + all migrations + seed.sql, and runs behavioural assertions.
# Needs Postgres server binaries (apt install postgresql). Does not touch any cloud project.
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
TMP="$(pwd)/.tmp-pg"
PORT="${PGPORT_VALIDATE:-54329}"
rm -rf "$TMP"; mkdir -p "$TMP"
RUNAS=""
if [ "$(id -u)" = "0" ]; then
  id pgvalidate >/dev/null 2>&1 || useradd -M pgvalidate
  chown -R pgvalidate "$TMP"; chmod 755 "$(pwd)"
  RUNAS="sudo -u pgvalidate"
  command -v sudo >/dev/null || RUNAS="su pgvalidate -s /bin/bash -c"
fi
run() { if [ -n "$RUNAS" ]; then $RUNAS "$@"; else "$@"; fi; }
run "$PGBIN/initdb" -D "$TMP/data" -U postgres -A trust >/dev/null
run "$PGBIN/pg_ctl" -D "$TMP/data" -o "-p $PORT -k $TMP" -l "$TMP/log" start >/dev/null
trap 'run "$PGBIN/pg_ctl" -D "$TMP/data" stop -m fast >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
sleep 1
PSQL=(psql -h "$TMP" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -c "create extension pgcrypto;" -f scripts/sql/supabase-stubs.sql
for f in supabase/migrations/*.sql; do echo "applying $f"; "${PSQL[@]}" -f "$f"; done
echo "applying supabase/seed.sql"; "${PSQL[@]}" -f supabase/seed.sql
EXPECTED=$(npx tsx -e "
import { buildDemoReports, pointsForTransition, balanceOf, DEMO_USER_ID } from './packages/shared/src/index';
const { reports } = buildDemoReports();
const entries = reports.filter(r => r.reporter_id === DEMO_USER_ID).flatMap(r => pointsForTransition(null, r.status, r));
console.log(balanceOf(entries));")
echo "expected demo balance from points.ts: $EXPECTED"
"${PSQL[@]}" -v expected_balance="$EXPECTED" -f scripts/sql/assertions.sql
