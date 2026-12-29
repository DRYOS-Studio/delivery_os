#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB_NAME="${CONTRACT_GATE_TEST_DB:-dryos_contract_gate_isolated}"
CONTAINER="${CONTRACT_GATE_TEST_CONTAINER:-$DB_NAME}"

apply_sql_file() {
  local f="$1"
  local base
  base="$(basename "$f")"
  if [[ "$base" == "20261126130000_operations_catalog_group.sql" ]]; then
    if [[ "$USE_DOCKER" == "1" ]]; then
      sed 's/LANGUAGE plplpgsql/LANGUAGE plpgsql/g' "$f" | docker exec -i "$CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 \
        -f /dev/stdin >/dev/null
    else
      local tmp="/tmp/dryos-mig-$$.sql"
      sed 's/LANGUAGE plplpgsql/LANGUAGE plpgsql/g' "$f" >"$tmp"
      chmod a+r "$tmp"
      sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$DB_NAME" -f "$tmp" >/dev/null
      rm -f "$tmp"
    fi
    return
  fi
  if [[ "$USE_DOCKER" == "1" ]]; then
    docker exec -i "$CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 \
      -f /dev/stdin <"$f" >/dev/null
  else
    sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$DB_NAME" -f "$f" >/dev/null
  fi
}

run_psql() {
  if [[ "$USE_DOCKER" == "1" ]]; then
    docker exec -i "$CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 "$@"
  else
    sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$DB_NAME" "$@"
  fi
  local rc=$?
  if [[ $rc -ne 0 ]]; then
    exit "$rc"
  fi
}

if command -v docker >/dev/null 2>&1 && [[ "${FORCE_LOCAL_PG:-}" != "1" ]]; then
  USE_DOCKER=1
  if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
    if docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER"; then
      docker rm -f "$CONTAINER" >/dev/null
    fi
    docker run -d --name "$CONTAINER" --network none \
      -e POSTGRES_PASSWORD=isolated-fixture-only postgres:17 >/dev/null
    sleep 3
  fi
else
  USE_DOCKER=0
  sudo pg_ctlcluster 16 main start 2>/dev/null || true
  sudo -u postgres psql -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS $DB_NAME;" -c "CREATE DATABASE $DB_NAME;" postgres
fi

echo "== bootstrap + migrations (backend: $([ "$USE_DOCKER" = 1 ] && echo docker || echo local-pg)) =="
if [[ "$USE_DOCKER" == "1" ]]; then
  docker exec -i "$CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 \
    -f /dev/stdin <"$ROOT/scripts/isolated-pg-bootstrap.sql" >/dev/null
else
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$DB_NAME" \
    -f "$ROOT/scripts/isolated-pg-bootstrap.sql" >/dev/null
fi

migration_count=0
for f in "$ROOT"/supabase/migrations/*.sql; do
  apply_sql_file "$f"
  migration_count=$((migration_count + 1))
done
echo "Applied $migration_count migrations."

echo "== scenario tests =="
run_psql -f "$ROOT/scripts/client-contract-gate-pg-test.sql"

echo "== column sanity =="
run_psql -t -c "
SELECT EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'client_registration_invitations'
    AND column_name = 'approved_at'
) AS has_approved_at,
EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'client_charges'
    AND column_name = 'client_contract_id'
) AS has_client_contract_id;
"

echo "== dev_demo gate legado (só trecho clientes + gates) =="
run_psql <<'SQL'
INSERT INTO public.clients (name, slug) VALUES ('Demo Gate', 'demo-gate-smoke')
ON CONFLICT (slug) DO NOTHING;
DELETE FROM public.client_contract_gates
WHERE client_id = (SELECT id FROM public.clients WHERE slug = 'demo-gate-smoke');
INSERT INTO public.operations (client_id, catalog_group, name, status)
SELECT c.id, 'dryos_os', 'Demo Gate Op', 'em_construcao'
FROM public.clients c
WHERE c.slug = 'demo-gate-smoke'
  AND NOT EXISTS (
    SELECT 1 FROM public.operations o WHERE o.name = 'Demo Gate Op'
  );
SQL

echo "=== client-contract-gate isolated test: PASSED ==="