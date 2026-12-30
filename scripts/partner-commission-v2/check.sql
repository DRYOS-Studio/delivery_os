-- Bateria: virada partner_commission_rules_v2 (6% → 10%, relink, recálculo pendentes).
\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

INSERT INTO auth.users(id, email) VALUES
('a1111111-1111-4111-8111-111111111111', 'admin@v2.invalid');
INSERT INTO public.profiles(id, role) VALUES
('a1111111-1111-4111-8111-111111111111', 'admin')
ON CONFLICT (id) DO UPDATE SET role = excluded.role;

INSERT INTO public.referral_partners(id, name, commission_payment_day) VALUES
('b1111111-1111-4111-8111-111111111111', 'V2 PARTNER', 10),
('b2222222-2222-4222-8222-222222222222', 'V2 PARTNER FIX', 10);

INSERT INTO public.clients(id, name, slug) VALUES
('c1111111-1111-4111-8111-111111111111', 'V2 CLIENT', 'v2-client');

INSERT INTO public.client_contracts(
  id, client_id, label, status, start_date, monthly_value
) VALUES
('f0c11111-1111-4111-8111-111111111111', 'c1111111-1111-4111-8111-111111111111',
 'Contrato V2', 'vigente', '2025-06-01', 1000);

INSERT INTO public.operations(id, client_id, catalog_group, name, status) VALUES
('e1111111-1111-4111-8111-111111111111', 'c1111111-1111-4111-8111-111111111111', 'dryos_os', 'V2 OP', 'em_operacao');
UPDATE public.client_contracts
SET operation_id = 'e1111111-1111-4111-8111-111111111111'
WHERE id = 'f0c11111-1111-4111-8111-111111111111';

INSERT INTO public.operation_financials(operation_id, monthly_recurring_revenue, tax_rate_pct) VALUES
('e1111111-1111-4111-8111-111111111111', 2000, 10);

INSERT INTO public.operation_costs(
  id, operation_id, label, category, recurrence, commission_percent, amount, started_at, referral_partner_id
) VALUES
('f1111111-1111-4111-8111-111111111111', 'e1111111-1111-4111-8111-111111111111', 'Comissão % V2', 'comissoes', 'mensal',
 10, NULL, (date_trunc('month', current_date) - interval '6 months')::date, 'b1111111-1111-4111-8111-111111111111');

INSERT INTO public.client_charges(
  id, client_id, client_contract_id, operation_id, charge_type, competence, due_date, amount, status, paid_amount, paid_at
) VALUES
('a2111111-1111-4111-8111-111111111111', 'c1111111-1111-4111-8111-111111111111', NULL, 'e1111111-1111-4111-8111-111111111111', 'avulsa',
 (date_trunc('month', current_date) - interval '2 months')::date,
 (date_trunc('month', current_date) - interval '1 month')::date + 4, 1000, 'paga', 1000,
 (date_trunc('month', current_date) - interval '1 month')::date + 4),
('a2111111-1111-4111-8111-111111111112', 'c1111111-1111-4111-8111-111111111111', NULL, 'e1111111-1111-4111-8111-111111111111', 'avulsa',
 (date_trunc('month', current_date) - interval '1 month')::date,
 (date_trunc('month', current_date) - interval '1 month')::date + 9, 1000, 'paga', 500,
 (date_trunc('month', current_date) - interval '1 month')::date + 6),
('a2111111-1111-4111-8111-111111111113', 'c1111111-1111-4111-8111-111111111111', 'f0c11111-1111-4111-8111-111111111111',
 'e1111111-1111-4111-8111-111111111111', 'mensalidade',
 date_trunc('month', current_date)::date,
 date_trunc('month', current_date)::date + 9, 1000, 'prevista', 0, NULL),
('a2111111-1111-4111-8111-111111111199', 'c1111111-1111-4111-8111-111111111111', NULL, 'e1111111-1111-4111-8111-111111111111', 'avulsa',
 (date_trunc('month', current_date) - interval '3 months')::date,
 (date_trunc('month', current_date) - interval '2 months')::date + 4, 1000, 'paga', 1000,
 (date_trunc('month', current_date) - interval '2 months')::date + 4);

INSERT INTO public.client_charge_disbursements(
  id, client_charge_id, client_id, category, amount, description, referral_partner_id, operation_cost_id, paid_at, due_date
) VALUES
('d3111111-1111-4111-8111-111111111111', 'a2111111-1111-4111-8111-111111111111', 'c1111111-1111-4111-8111-111111111111', 'comissao', 94.00,
 'Comissão % V2', 'b1111111-1111-4111-8111-111111111111', 'f1111111-1111-4111-8111-111111111111', NULL,
 date_trunc('month', current_date)::date + 9),
('d3111111-1111-4111-8111-111111111112', 'a2111111-1111-4111-8111-111111111199', 'c1111111-1111-4111-8111-111111111111', 'comissao', 94.00,
 'Sem cost_id', 'b2222222-2222-4222-8222-222222222222', NULL, NULL,
 date_trunc('month', current_date)::date + 9),
('d3111111-1111-4111-8111-111111111113', 'a2111111-1111-4111-8111-111111111112', 'c1111111-1111-4111-8111-111111111111', 'comissao', 47.00,
 'Parcial', 'b1111111-1111-4111-8111-111111111111', 'f1111111-1111-4111-8111-111111111111', NULL,
 date_trunc('month', current_date)::date + 9),
('d3111111-1111-4111-8111-111111111114', 'a2111111-1111-4111-8111-111111111199', 'c1111111-1111-4111-8111-111111111111', 'comissao', 94.00,
 'Já pago', 'b1111111-1111-4111-8111-111111111111', 'f1111111-1111-4111-8111-111111111111',
 (date_trunc('month', current_date) - interval '1 month')::date + 20,
 date_trunc('month', current_date)::date + 9);

\echo === Antes da virada
SELECT 'CHECK reference_tax_before_activation ' || CASE
  WHEN public.partner_commission_reference_tax_pct() = 6 THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK privileged_session_owner ' || CASE
  WHEN public.partner_commission_privileged_session() THEN 'PASS' ELSE 'FAIL'
END;

\echo === Ativação v2 (conversão fixa 150 + recálculo)
INSERT INTO public.operation_costs(
  id, operation_id, label, category, recurrence, commission_percent, amount, started_at, referral_partner_id
) VALUES
('f2222222-2222-4222-8222-222222222222', 'e1111111-1111-4111-8111-111111111111', 'Comissão fixa V2', 'comissoes', 'mensal',
 10, NULL, (date_trunc('month', current_date) - interval '6 months')::date, 'b2222222-2222-4222-8222-222222222222');

BEGIN;
SELECT public.activate_partner_commission_rules_v2(
  jsonb_build_array(
    jsonb_build_object('cost_id', 'f2222222-2222-4222-8222-222222222222', 'amount', 150)
  )
)::text AS activate_result \gset
COMMIT;

SELECT 'CHECK activated_flag ' || CASE WHEN public.partner_commission_rules_v2_activated() THEN 'PASS' ELSE 'FAIL' END;
SELECT 'CHECK reference_tax_after_activation ' || CASE
  WHEN public.partner_commission_reference_tax_pct() = 10 THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK relinked_disbursement ' || CASE
  WHEN (SELECT operation_cost_id FROM public.client_charge_disbursements WHERE id = 'd3111111-1111-4111-8111-111111111112')
    = 'f2222222-2222-4222-8222-222222222222'::uuid
  THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK pending_full_recalc_10pct ' || CASE
  WHEN (SELECT amount FROM public.client_charge_disbursements WHERE id = 'd3111111-1111-4111-8111-111111111111') = 90.00
  THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK pending_partial_recalc ' || CASE
  WHEN (SELECT amount FROM public.client_charge_disbursements WHERE id = 'd3111111-1111-4111-8111-111111111113') = 45.00
  THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK paid_disbursement_amount_unchanged ' || CASE
  WHEN (SELECT amount FROM public.client_charge_disbursements WHERE id = 'd3111111-1111-4111-8111-111111111114') = 94.00
  THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK disbursement_kind_backfill ' || CASE
  WHEN NOT EXISTS (
    SELECT 1 FROM public.client_charge_disbursements d
    WHERE d.category = 'comissao' AND d.commission_disbursement_kind IS NULL
  ) THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK activate_json_includes_relinked ' || CASE
  WHEN (:'activate_result'::jsonb ? 'relinked_ids')
    AND jsonb_array_length((:'activate_result'::jsonb -> 'relinked_ids')) >= 1
  THEN 'PASS' ELSE 'FAIL'
END;

\echo === Segunda ativação (noop)
SELECT 'CHECK second_activation_noop ' || CASE
  WHEN (public.activate_partner_commission_rules_v2('[]'::jsonb) ->> 'noop') = 'true'
  THEN 'PASS' ELSE 'FAIL'
END;

\echo === Mensalidade paga + recálculo RPC custo fixo
DELETE FROM public.client_charge_disbursements
WHERE operation_cost_id = 'f2222222-2222-4222-8222-222222222222'::uuid
  AND paid_at IS NULL
  AND charge_competence_month = date_trunc(
    'month', (date_trunc('month', current_date) - interval '1 month')
  )::date;

INSERT INTO public.client_charges(
  id, client_id, client_contract_id, operation_id, charge_type, competence, due_date, amount, status, paid_amount, paid_at
) VALUES
('a2111111-1111-4111-8111-111111111114', 'c1111111-1111-4111-8111-111111111111', 'f0c11111-1111-4111-8111-111111111111',
 'e1111111-1111-4111-8111-111111111111', 'mensalidade',
 (date_trunc('month', current_date) - interval '1 month')::date,
 (date_trunc('month', current_date) - interval '1 month')::date + 5, 1000, 'paga', 1000,
 (date_trunc('month', current_date) - interval '1 month')::date + 5);

INSERT INTO public.client_charge_disbursements(
  id, client_charge_id, client_id, category, amount, description, referral_partner_id, operation_cost_id,
  paid_at, due_date, commission_disbursement_kind, charge_competence_month
) VALUES
('d3111111-1111-4111-8111-111111111115', 'a2111111-1111-4111-8111-111111111114', 'c1111111-1111-4111-8111-111111111111', 'comissao', 149.00,
 'Fixo pré RPC', 'b2222222-2222-4222-8222-222222222222', 'f2222222-2222-4222-8222-222222222222', NULL,
 date_trunc('month', current_date)::date + 9, 'fixed_monthly',
 date_trunc('month', (date_trunc('month', current_date) - interval '1 month'))::date);

SELECT public.recalculate_pending_partner_commission_disbursements_for_cost(
  'f2222222-2222-4222-8222-222222222222'::uuid
);
SELECT 'CHECK recalc_single_cost_rpc ' || CASE
  WHEN (SELECT amount FROM public.client_charge_disbursements WHERE id = 'd3111111-1111-4111-8111-111111111115') = 150.00
  THEN 'PASS' ELSE 'FAIL'
END;

\echo === Ativação sem conversões (noop já ativado)
SELECT 'CHECK activate_empty_conversions_idempotent ' || CASE
  WHEN (public.activate_partner_commission_rules_v2('[]'::jsonb) ->> 'noop') = 'true'
  THEN 'PASS' ELSE 'FAIL'
END;

\echo === Segurança: membro authenticator não executa virada/recálculo
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'partner_v2_member') THEN
    CREATE ROLE partner_v2_member NOINHERIT LOGIN PASSWORD 'partner_v2_member' IN ROLE authenticated;
  END IF;
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO partner_v2_member', current_database());
END $$;
INSERT INTO auth.users(id, email) VALUES
('01111111-1111-4111-8111-111111111112', 'member@v2.invalid')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles(id, role) VALUES
('01111111-1111-4111-8111-111111111112', 'member')
ON CONFLICT (id) DO UPDATE SET role = excluded.role;

CREATE OR REPLACE FUNCTION public.partner_commission_v2_member_security_probe() RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  ok_activate boolean := false;
  ok_recalc boolean := false;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '01111111-1111-4111-8111-111111111112', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  BEGIN
    PERFORM public.activate_partner_commission_rules_v2('[]'::jsonb);
  EXCEPTION
    WHEN OTHERS THEN
      IF SQLSTATE = '42501' THEN
        ok_activate := true;
      ELSE
        RAISE;
      END IF;
  END;
  IF NOT ok_activate THEN
    RETURN false;
  END IF;
  BEGIN
    PERFORM public.recalculate_pending_partner_commission_disbursements_for_cost(
      'f2222222-2222-4222-8222-222222222222'::uuid
    );
  EXCEPTION
    WHEN OTHERS THEN
      IF SQLSTATE = '42501' THEN
        ok_recalc := true;
      ELSE
        RAISE;
      END IF;
  END;
  RETURN ok_recalc;
END $$;
ALTER FUNCTION public.partner_commission_v2_member_security_probe() OWNER TO partner_v2_member;

BEGIN;
SET SESSION AUTHORIZATION partner_v2_member;
SELECT 'CHECK member_authenticator_forbidden_activate_recalc ' || CASE
  WHEN public.partner_commission_v2_member_security_probe() THEN 'PASS' ELSE 'FAIL'
END;
RESET SESSION AUTHORIZATION;
COMMIT;

DROP FUNCTION public.partner_commission_v2_member_security_probe();