#!/usr/bin/env bash
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGDATA="${PGDATA:-/tmp/dos-partner-v2-pgdata}"
PORT="${PARTNER_V2_PGPORT:-$((55440 + RANDOM % 200))}"
export PGDATA
SOCKET_DIR="/tmp/dos-pg-socket-$$"
mkdir -p "$SOCKET_DIR"
chmod 700 "$SOCKET_DIR"

cleanup() {
  "${PGCTL:-/usr/lib/postgresql/16/bin/pg_ctl}" -D "$PGDATA" -m fast stop >/dev/null 2>&1 || true
}
trap cleanup EXIT

INITDB="$(command -v initdb || true)"
PGCTL="$(command -v pg_ctl || true)"
if [ -z "$INITDB" ]; then
  INITDB="/usr/lib/postgresql/16/bin/initdb"
  PGCTL="/usr/lib/postgresql/16/bin/pg_ctl"
fi

if [ ! -f "$PGDATA/PG_VERSION" ]; then
  "$INITDB" -D "$PGDATA" -U postgres --no-instructions >/dev/null
fi

"$PGCTL" -D "$PGDATA" -o "-p $PORT -k $SOCKET_DIR" -w start

export PGHOST="$SOCKET_DIR"
export PGUSER=postgres
export PGPORT="$PORT"

psql() { command psql -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" "$@"; }
createdb() { command createdb -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" "$@"; }

createdb dos_partner_v2 2>/dev/null || true
psql -d dos_partner_v2 -v ON_ERROR_STOP=1 -q -f "$ROOT/scripts/isolated-pg-bootstrap.sql" || exit 2

while IFS= read -r f; do
  psql -d dos_partner_v2 -v ON_ERROR_STOP=1 -q -f "$f" || {
    echo "Migration failed: $(basename "$f")"
    exit 3
  }
done < <(ls "$ROOT"/supabase/migrations/*.sql | sort)

psql -d dos_partner_v2 -c "GRANT USAGE ON SCHEMA public,auth TO authenticated,anon; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO authenticated,anon;" >/dev/null

out="$(psql -d dos_partner_v2 -f "$ROOT/scripts/partner-commission-v2/check.sql" 2>&1)" || true
printf '%s\n' "$out" | grep -E '^(CHECK |===)' || true
total="$(echo "$out" | grep -c '^CHECK ' || true)"
fails="$(echo "$out" | grep '^CHECK ' | grep -vc ' PASS$' || true)"
if echo "$out" | grep -q "^ERROR:"; then echo "ERRO NA BATERIA"; exit 4; fi
if [ "${fails:-0}" != 0 ]; then echo "HÁ $fails FALHA(S) EM $total"; exit 5; fi
if [ "${total:-0}" -lt 10 ]; then
  echo "BATERIA INCOMPLETA ($total checks)"
  echo "$out" | tail -15
  exit 6
fi
echo "POSTGRES_OK: $total checks passed"