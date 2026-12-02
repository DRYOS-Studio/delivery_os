#!/usr/bin/env bash
# Postgres descartável (container próprio, --network none, dados sintéticos): aplica as migrations e roda
# as baterias de permissão em scripts/access-hardening/*.sql. Cada bateria usa container novo.
# Nunca toca banco existente. Remove o próprio container ao final.
# Obs.: o replay não usa ON_ERROR_STOP porque a migration 20261126130000 tem erro histórico conhecido
# (LANGUAGE plplpgsql); o erro é impresso e o replay segue. Não é replay 100% limpo.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IMG="${PG_IMAGE:-postgres:17}"
fail=0
for t in a1a2 a3a4a5 r2; do
  C="dos-access-hardening-$t-$$"
  docker run -d --name "$C" --network none -e POSTGRES_PASSWORD=lab -v "$ROOT:/repo:ro" "$IMG" >/dev/null || exit 3
  for i in $(seq 1 60); do docker exec "$C" pg_isready -U postgres -q && break; sleep 1; done; sleep 2
  p() { docker exec -i "$C" psql -U postgres -d postgres -X -q "$@"; }
  p -v ON_ERROR_STOP=1 -f /repo/scripts/isolated-pg-bootstrap.sql >/dev/null
  for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort); do p -f "/repo/supabase/migrations/$(basename "$f")" 2>&1 | grep ERROR; done
  p -c "GRANT USAGE ON SCHEMA public,auth TO authenticated,anon; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO authenticated,anon; GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated,anon;" >/dev/null
  out="$(p -f "/repo/scripts/access-hardening/$t.sql" 2>&1)"
  echo "$out" | grep CHECK
  echo "$out" | grep -q "FAIL" && fail=1
  docker rm -f "$C" >/dev/null || echo "AVISO: não removi $C"
done
[ "$fail" = 0 ] && echo "TODAS AS VERIFICAÇÕES PASSARAM" || { echo "HÁ FALHAS"; exit 1; }
