#!/usr/bin/env bash
# Backfill idempotente de despesas de comissão (client_charge_disbursements).
# Pré-requisito: migrations aplicadas + parceiros e custos de comissão configurados.
#
# Uso:
#   SUPABASE_SERVICE_ROLE_KEY=... NEXT_PUBLIC_SUPABASE_URL=... ./scripts/backfill-commission-disbursements.sh
#   CLIENT_ID=<uuid> LIMIT=50 ./scripts/backfill-commission-disbursements.sh

set -euo pipefail
cd "$(dirname "$0")/.."

export CLIENT_ID="${CLIENT_ID:-}"
export LIMIT="${LIMIT:-}"

npx --yes tsx scripts/backfill-commission-disbursements.ts