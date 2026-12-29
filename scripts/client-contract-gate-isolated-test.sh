#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB_NAME="${CONTRACT_GATE_TEST_DB:-dryos_contract_gate_isolated}"

run_sql() {
  docker exec -i "$DB_NAME" psql -U postgres -v ON_ERROR_STOP=1 "$@"
}

if ! docker ps --format '{{.Names}}' | grep -qx "$DB_NAME"; then
  docker run -d --name "$DB_NAME" --network none \
    -e POSTGRES_PASSWORD=isolated-fixture-only postgres:17 >/dev/null
  sleep 2
fi

docker exec -i "$DB_NAME" psql -U postgres -v ON_ERROR_STOP=1 \
  -f /dev/stdin <"$ROOT/scripts/isolated-pg-bootstrap.sql" >/dev/null

for f in "$ROOT"/supabase/migrations/*.sql; do
  docker exec -i "$DB_NAME" psql -U postgres -v ON_ERROR_STOP=1 \
    -f /dev/stdin <"$f" >/dev/null
done

run_sql <<'SQL'
DO $$
DECLARE
  v_client uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.clients (id, name, slug, journey_status)
  VALUES (v_client, 'Gate Test', 'gate-test-' || substr(v_client::text, 1, 8), 'em_cadastro');

  ASSERT EXISTS (SELECT 1 FROM public.client_contract_gates WHERE client_id = v_client);

  BEGIN
    INSERT INTO public.operations (client_id, catalog_group, name, status)
    VALUES (v_client, 'dryos_os', 'Op bloqueada', 'em_construcao');
    RAISE EXCEPTION 'expected operation insert to fail';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%Operação bloqueada%' THEN
      RAISE;
    END IF;
  END;

  INSERT INTO public.client_contracts (
    client_id, label, status, start_date, size_bytes
  ) VALUES (v_client, 'C1', 'vigente', CURRENT_DATE, 0);

  INSERT INTO public.operations (client_id, catalog_group, name, status)
  VALUES (v_client, 'dryos_os', 'Op ok', 'em_construcao');

  RAISE NOTICE 'client contract gate isolated test OK';
END $$;
SQL

echo "=== client-contract-gate isolated test: PASSED ==="