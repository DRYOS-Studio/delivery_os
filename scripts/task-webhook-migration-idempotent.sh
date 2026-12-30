#!/usr/bin/env bash
# Aplica 20261230150000_task_webhook_outbound.sql duas vezes (idempotência).
# Uso: DATABASE_URL='postgres://...' ./scripts/task-webhook-migration-idempotent.sh

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SQL="$ROOT/supabase/migrations/20261230150000_task_webhook_outbound.sql"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL não definido — pule execução real (CI sem Postgres)." >&2
  exit 0
fi

if ! command -v psql >/dev/null 2>&1; then
  echo "psql não encontrado." >&2
  exit 1
fi

for run in 1 2; do
  echo "== migration run $run =="
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$SQL"
done

echo "OK: migration aplicada 2x sem erro."