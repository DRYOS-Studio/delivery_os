#!/usr/bin/env bash
# Postgres descartável: migrations + scripts/partner-commission-v2/check.sql
# (virada partner_commission_rules_v2, relink, recálculo 6% → 10%).
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IMG="${PG_IMAGE:-postgres:17}"
C="dos-partner-commission-v2-$$"
cleanup() { docker rm -f "$C" >/dev/null 2>&1 || echo "AVISO: não removi $C"; }
trap cleanup EXIT

docker run -d --name "$C" --network none -e POSTGRES_PASSWORD=lab -v "$ROOT:/repo:ro" "$IMG" >/dev/null || exit 3
for _ in $(seq 1 60); do docker exec "$C" pg_isready -U postgres -q && break; sleep 1; done; sleep 2
p() { docker exec -i "$C" psql -U postgres -d postgres -X -q "$@"; }

p -v ON_ERROR_STOP=1 -f /repo/scripts/isolated-pg-bootstrap.sql >/dev/null || exit 4
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort); do
  b="$(basename "$f")"
  p -f "/repo/supabase/migrations/$b" 2>&1 | grep ERROR | sed "s|^|[$b] |"
done
p -c "GRANT USAGE ON SCHEMA public,auth TO authenticated,anon; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO authenticated,anon;" >/dev/null

out="$(p -f /repo/scripts/partner-commission-v2/check.sql 2>&1)"
echo "$out" | grep -E "^(CHECK|===|psql|ERROR)"
total="$(echo "$out" | grep -c '^CHECK ')"
fails="$(echo "$out" | grep '^CHECK ' | grep -vc ' PASS$')"
if echo "$out" | grep -q "ERROR"; then echo "ERRO NA BATERIA"; exit 1; fi
if [ "$total" -lt 12 ]; then echo "BATERIA INCOMPLETA ($total checks)"; exit 1; fi
if [ "$fails" = 0 ]; then echo "TODAS AS $total VERIFICAÇÕES PASSARAM"; else echo "HÁ $fails FALHA(S) EM $total"; exit 1; fi