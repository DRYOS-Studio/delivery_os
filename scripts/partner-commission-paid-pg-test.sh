#!/usr/bin/env bash
# Postgres descartável (container próprio, --network none, dados sintéticos): aplica as migrations
# e roda scripts/partner-commission-paid/check.sql — comissão marcada como paga na despesa do
# recebimento precisa aparecer como paga na ficha do parceiro e no portal /parceiro.
# Nunca toca banco existente. Remove o próprio container ao final.
#
# Variáveis opcionais:
#   PG_IMAGE=postgres:17            imagem do Postgres
#   UNTIL_MIGRATION=<prefixo>       para o replay ANTES desta migration (prova RED da versão anterior)
#   REPLAY_AFTER="<a.sql> <b.sql>"  reaplica estas migrations no fim, nesta ordem (simula aplicação fora de sequência)
# Obs.: replay sem ON_ERROR_STOP porque a migration 20261126130000 tem erro histórico conhecido
# (LANGUAGE plplpgsql); o erro é impresso e o replay segue.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IMG="${PG_IMAGE:-postgres:17}"
C="dos-partner-commission-paid-$$"
cleanup() { docker rm -f "$C" >/dev/null 2>&1 || echo "AVISO: não removi $C"; }
trap cleanup EXIT

docker run -d --name "$C" --network none -e POSTGRES_PASSWORD=lab -v "$ROOT:/repo:ro" "$IMG" >/dev/null || exit 3
for _ in $(seq 1 60); do docker exec "$C" pg_isready -U postgres -q && break; sleep 1; done; sleep 2
p() { docker exec -i "$C" psql -U postgres -d postgres -X -q "$@"; }

p -v ON_ERROR_STOP=1 -f /repo/scripts/isolated-pg-bootstrap.sql >/dev/null || exit 4
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort); do
  b="$(basename "$f")"
  if [ -n "${UNTIL_MIGRATION:-}" ] && [[ "$b" > "$UNTIL_MIGRATION" || "$b" == "$UNTIL_MIGRATION"* ]]; then break; fi
  p -f "/repo/supabase/migrations/$b" 2>&1 | grep ERROR | sed "s|^|[$b] |"
done
for r in ${REPLAY_AFTER:-}; do
  p -f "/repo/supabase/migrations/$r" 2>&1 | grep ERROR | sed "s|^|[replay $r] |"
done
p -c "GRANT USAGE ON SCHEMA public,auth TO authenticated,anon; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO authenticated,anon;" >/dev/null

out="$(p -f /repo/scripts/partner-commission-paid/check.sql 2>&1)"
echo "$out" | grep -E "^(CHECK|===|psql|ERROR)" 
total="$(echo "$out" | grep -c '^CHECK ')"
fails="$(echo "$out" | grep '^CHECK ' | grep -vc ' PASS$')"
if echo "$out" | grep -q "ERROR"; then echo "ERRO NA BATERIA"; exit 1; fi
if [ "$total" -lt 15 ]; then echo "BATERIA INCOMPLETA ($total checks)"; exit 1; fi
if [ "$fails" = 0 ]; then echo "TODAS AS $total VERIFICAÇÕES PASSARAM"; else echo "HÁ $fails FALHA(S) EM $total"; exit 1; fi
