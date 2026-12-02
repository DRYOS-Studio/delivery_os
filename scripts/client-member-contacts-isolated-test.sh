#!/usr/bin/env bash
# RLS: contatos do cliente e pessoas externas — admin vs membro; web profiles.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB_NAME="${CLIENT_CONTACTS_TEST_DB:-dryos_client_contacts}"

ADMIN_ID='11111111-1111-4111-8111-111111111111'
MEMBER_ID='22222222-2222-4222-8222-222222222222'
CLIENT_A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
OP_A='cccccccc-cccc-4ccc-8ccc-cccccccccccc'
EXT_PERSON='ffffffff-ffff-4fff-8fff-ffffffffffff'

fail() { echo "ASSERT FAIL: $*" >&2; exit 1; }
pass() { echo "ASSERT OK: $*"; }

if ! command -v psql >/dev/null 2>&1; then
  echo "SKIP: psql not found"
  exit 2
fi
if ! sudo -u postgres psql -tAc "SELECT 1" >/dev/null 2>&1; then
  echo "SKIP: postgres not running"
  exit 2
fi

run_sql() { sudo -u postgres psql -v ON_ERROR_STOP=1 -d "${DB_NAME}" "$@"; }
run_rls() { PGPASSWORD=rls_tester psql -v ON_ERROR_STOP=1 -h localhost -U rls_tester -d "${DB_NAME}" "$@"; }

reset_db() {
  sudo -u postgres psql -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS ${DB_NAME};"
  sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE DATABASE ${DB_NAME};"
  run_sql -f "${ROOT}/scripts/isolated-pg-bootstrap.sql"
  run_sql <<SQL
GRANT CONNECT ON DATABASE ${DB_NAME} TO authenticated, rls_tester;
GRANT USAGE ON SCHEMA public TO authenticated, rls_tester;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, rls_tester;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, rls_tester;
SQL
}

apply_migrations() {
  while IFS= read -r -d '' f; do
    echo "Applying $(basename "$f")..."
    run_sql -f "$f"
  done < <(find "${ROOT}/supabase/migrations" -maxdepth 1 -name '*.sql' -print0 | sort -z)
}

seed() {
  run_sql <<SQL
INSERT INTO auth.users (id, email) VALUES
  ('${ADMIN_ID}', 'admin@test.local'),
  ('${MEMBER_ID}', 'member@test.local');
INSERT INTO public.profiles (id, role) VALUES
  ('${ADMIN_ID}', 'admin'),
  ('${MEMBER_ID}', 'member')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role;

INSERT INTO public.clients (id, name, slug) VALUES
  ('${CLIENT_A}', 'Client A', 'client-a');

INSERT INTO public.client_sensitive_contacts (
  client_id, cnpj, primary_contact_email, address_city
) VALUES (
  '${CLIENT_A}', '12345678000199', 'secreto@cliente.com', 'São Paulo'
);

INSERT INTO public.operations (id, client_id, product_line, name, status) VALUES
  ('${OP_A}', '${CLIENT_A}', 'core', 'Op A', 'em_operacao');

INSERT INTO public.operation_members (profile_id, operation_id) VALUES
  ('${MEMBER_ID}', '${OP_A}');

INSERT INTO public.persons (id, name, kind, external_role, client_id, email) VALUES
  ('${EXT_PERSON}', 'Contato Externo', 'external', 'CEO', '${CLIENT_A}', NULL);

INSERT INTO public.person_external_contacts (person_id, email) VALUES
  ('${EXT_PERSON}', 'externo@empresa.com');

INSERT INTO public.client_web_profiles (client_id, kind, url, label) VALUES
  ('${CLIENT_A}', 'website', 'https://example.com', 'Principal'),
  ('${CLIENT_A}', 'instagram', '@marca', 'Perfil 1'),
  ('${CLIENT_A}', 'instagram', '@marca.br', 'Perfil 2');
SQL
}

echo "== client member contacts isolated DB: ${DB_NAME}"
reset_db
apply_migrations
seed

rls_as() {
  local uid="$1"
  shift
  run_rls <<SQL
BEGIN;
SET LOCAL "request.jwt.claim.sub" = '${uid}';
$*
COMMIT;
SQL
}

# member cannot read sensitive contacts
CNT=$(rls_as "${MEMBER_ID}" "SELECT count(*)::text FROM public.client_sensitive_contacts;" | tail -1)
[[ "$CNT" == "0" ]] || fail "member saw client_sensitive_contacts ($CNT)"
pass "member blocked on client_sensitive_contacts"

if rls_as "${MEMBER_ID}" "SELECT cnpj FROM public.clients WHERE id='${CLIENT_A}';" 2>/dev/null; then
  fail "cnpj column must not exist on clients"
fi
pass "member clients row has no cnpj column"

# admin reads sensitive
EMAIL=$(rls_as "${ADMIN_ID}" "SELECT primary_contact_email FROM public.client_sensitive_contacts WHERE client_id='${CLIENT_A}';" | tail -1)
[[ "$EMAIL" == "secreto@cliente.com" ]] || fail "admin should read contact email"
pass "admin reads client_sensitive_contacts"

# member cannot read external person contacts
PEC=$(rls_as "${MEMBER_ID}" "SELECT count(*)::text FROM public.person_external_contacts;" | tail -1)
[[ "$PEC" == "0" ]] || fail "member saw person_external_contacts ($PEC)"
pass "member blocked on person_external_contacts"

# member reads web profiles (2 instagram)
WEB=$(rls_as "${MEMBER_ID}" "SELECT count(*)::text FROM public.client_web_profiles WHERE client_id='${CLIENT_A}';" | tail -1)
[[ "$WEB" == "3" ]] || fail "member should read 3 web profiles (saw $WEB)"
pass "member reads client_web_profiles"

if rls_as "${MEMBER_ID}" "INSERT INTO public.client_web_profiles (client_id, kind, url) VALUES ('${CLIENT_A}', 'tiktok', '@dryos');" 2>&1; then
  fail "member must not insert web profiles"
else
  pass "member blocked INSERT web profiles"
fi

rls_as "${ADMIN_ID}" "INSERT INTO public.client_web_profiles (client_id, kind, url) VALUES ('${CLIENT_A}', 'google_business', 'https://g.page/example');" >/dev/null
pass "admin inserts web profile"

echo "ALL PASSED"