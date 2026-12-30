-- Bateria: virada partner_commission_rules_v2 (6% → 10%, relink, recálculo pendentes).
\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

INSERT INTO auth.users(id, email) VALUES
('11111111-1111-4111-8111-111111111111', 'admin@v2.invalid');
INSERT INTO public.profiles(id, role) VALUES
('11111111-1111-4111-8111-111111111111', 'admin')
ON CONFLICT (id) DO UPDATE SET role = excluded.role;

INSERT INTO public.referral_partners(id, name, commission_payment_day) VALUES
('b0000000-0000-4000-8000-000000000001', 'V2 PARTNER', 10),
('b0000000-0000-4000-8000-000000000002', 'V2 PARTNER FIX', 10);

INSERT INTO public.clients(id, name, slug) VALUES
('d0000000-0000-4000-8000-00000000000a', 'V2 CLIENT', 'v2-client');
INSERT INTO public.operations(id, client_id, product_line, name, status) VALUES
('e0000000-0000-4000-8000-00000000000a', 'd0000000-0000-4000-8000-00000000000a', 'core', 'V2 OP', 'em_operacao');
INSERT INTO public.operation_financials(operation_id, monthly_recurring_revenue, tax_rate_pct) VALUES
('e0000000-0000-4000-8000-00000000000a', 2000, 10);

-- Custo % 10 (amount NULL). Custo fixo candidato à conversão.
INSERT INTO public.operation_costs(
  id, operation_id, label, category, recurrence, commission_percent, amount, started_at, referral_partner_id
) VALUES
('f0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-00000000000a', 'Comissão % V2', 'comissoes', 'mensal',
 10, NULL, (date_trunc('month', current_date) - interval '6 months')::date, 'b0000000-0000-4000-8000-000000000001');

-- C1: paga integral 1000. C2: pagamento parcial 500. C3: mensalidade pendente (fixo não recalcula valor).
INSERT INTO public.client_charges(
  id, client_id, operation_id, charge_type, competence, due_date, amount, status, paid_amount, paid_at
) VALUES
('g1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-00000000000a', 'avulsa',
 (date_trunc('month', current_date) - interval '2 months')::date,
 (date_trunc('month', current_date) - interval '1 month')::date + 4, 1000, 'paga', 1000,
 (date_trunc('month', current_date) - interval '1 month')::date + 4),
('g1000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-00000000000a', 'avulsa',
 (date_trunc('month', current_date) - interval '1 month')::date,
 (date_trunc('month', current_date) - interval '1 month')::date + 9, 1000, 'paga', 500,
 (date_trunc('month', current_date) - interval '1 month')::date + 6),
('g1000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-00000000000a', 'mensalidade',
 date_trunc('month', current_date)::date,
 date_trunc('month', current_date)::date + 9, 1000, 'aberta', 0, NULL),
('g1000000-0000-4000-8000-000000000099', 'd0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-00000000000a', 'avulsa',
 (date_trunc('month', current_date) - interval '3 months')::date,
 (date_trunc('month', current_date) - interval '2 months')::date + 4, 1000, 'paga', 1000,
 (date_trunc('month', current_date) - interval '2 months')::date + 4);

-- D1 pendente ligado (94 @ 6%). D2 pendente sem cost_id (relink). D3 parcial pendente. D4 pago (não recalcula).
-- D5 mensalidade futura + custo fixo após conversão (skip warning scenario — criada após activate).
INSERT INTO public.client_charge_disbursements(
  id, client_charge_id, client_id, category, amount, description, referral_partner_id, operation_cost_id, paid_at, due_date
) VALUES
('h2000000-0000-4000-8000-000000000001', 'g1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-00000000000a', 'comissao', 94.00,
 'Comissão % V2', 'b0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-00000000000a', NULL,
 date_trunc('month', current_date)::date + 9),
('h2000000-0000-4000-8000-000000000002', 'g1000000-0000-4000-8000-000000000099', 'd0000000-0000-4000-8000-00000000000a', 'comissao', 94.00,
 'Sem cost_id', 'b0000000-0000-4000-8000-000000000001', NULL, NULL,
 date_trunc('month', current_date)::date + 9),
('h2000000-0000-4000-8000-000000000003', 'g1000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-00000000000a', 'comissao', 47.00,
 'Parcial', 'b0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-00000000000a', NULL,
 date_trunc('month', current_date)::date + 9),
('h2000000-0000-4000-8000-000000000004', 'g1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-00000000000a', 'comissao', 94.00,
 'Já pago', 'b0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-00000000000a',
 (date_trunc('month', current_date) - interval '1 month')::date + 20,
 date_trunc('month', current_date)::date + 9);

\echo === Antes da virada
SELECT 'CHECK reference_tax_before_activation ' || CASE
  WHEN public.partner_commission_reference_tax_pct() = 6 THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK percent_cost_amount_null ' || CASE
  WHEN EXISTS (
    SELECT 1 FROM public.operation_costs
    WHERE id = 'f0000000-0000-4000-8000-00000000000a' AND amount IS NULL AND commission_percent = 10
  ) THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK unlinked_disbursement_before ' || CASE
  WHEN EXISTS (
    SELECT 1 FROM public.client_charge_disbursements
    WHERE id = 'h2000000-0000-4000-8000-000000000002' AND operation_cost_id IS NULL
  ) THEN 'PASS' ELSE 'FAIL'
END;

\echo === Ativação v2 (conversão fixa 150 + recálculo)
INSERT INTO public.operation_costs(
  id, operation_id, label, category, recurrence, commission_percent, amount, started_at, referral_partner_id
) VALUES
('f0000000-0000-4000-8000-00000000000b', 'e0000000-0000-4000-8000-00000000000a', 'Comissão fixa V2', 'comissoes', 'mensal',
 NULL, NULL, (date_trunc('month', current_date) - interval '6 months')::date, 'b0000000-0000-4000-8000-000000000002');

BEGIN;
SELECT public.activate_partner_commission_rules_v2(
  jsonb_build_array(
    jsonb_build_object('cost_id', 'f0000000-0000-4000-8000-00000000000b', 'amount', 150)
  )
)::text AS activate_result \gset
COMMIT;

SELECT 'CHECK activated_flag ' || CASE WHEN public.partner_commission_rules_v2_activated() THEN 'PASS' ELSE 'FAIL' END;
SELECT 'CHECK reference_tax_after_activation ' || CASE
  WHEN public.partner_commission_reference_tax_pct() = 10 THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK settings_reference_tax_pct ' || CASE
  WHEN (SELECT (value ->> 'reference_tax_pct')::numeric FROM public.delivery_system_settings WHERE key = 'partner_commission_rules_v2') = 10
  THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK percent_cost_commission_mode ' || CASE
  WHEN (SELECT commission_mode FROM public.operation_costs WHERE id = 'f0000000-0000-4000-8000-00000000000a') = 'percent'
  THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK converted_fixed_monthly_cost ' || CASE
  WHEN (SELECT commission_mode::text || ':' || amount::text FROM public.operation_costs WHERE id = 'f0000000-0000-4000-8000-00000000000b') = 'fixed_monthly:150'
  THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK relinked_disbursement ' || CASE
  WHEN (SELECT operation_cost_id FROM public.client_charge_disbursements WHERE id = 'h2000000-0000-4000-8000-000000000002')
    = 'f0000000-0000-4000-8000-00000000000a'::uuid
  THEN 'PASS' ELSE 'FAIL'
END;
-- 1000 * 90% * 10% = 90.00
SELECT 'CHECK pending_full_recalc_10pct ' || CASE
  WHEN (SELECT amount FROM public.client_charge_disbursements WHERE id = 'h2000000-0000-4000-8000-000000000001') = 90.00
  THEN 'PASS' ELSE 'FAIL'
END;
-- 500 * 90% * 10% = 45.00
SELECT 'CHECK pending_partial_recalc ' || CASE
  WHEN (SELECT amount FROM public.client_charge_disbursements WHERE id = 'h2000000-0000-4000-8000-000000000003') = 45.00
  THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK paid_disbursement_amount_unchanged ' || CASE
  WHEN (SELECT amount FROM public.client_charge_disbursements WHERE id = 'h2000000-0000-4000-8000-000000000004') = 94.00
  THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK disbursement_kind_backfill ' || CASE
  WHEN NOT EXISTS (
    SELECT 1 FROM public.client_charge_disbursements d
    WHERE d.category = 'comissao' AND d.commission_disbursement_kind IS NULL
  ) THEN 'PASS' ELSE 'FAIL'
END;
SELECT 'CHECK charge_competence_month_backfill ' || CASE
  WHEN NOT EXISTS (
    SELECT 1 FROM public.client_charge_disbursements d
    WHERE d.category = 'comissao' AND d.charge_competence_month IS NULL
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

\echo === Mensalidade paga gera repasse fixo pendente
INSERT INTO public.client_charges(
  id, client_id, operation_id, charge_type, competence, due_date, amount, status, paid_amount, paid_at
) VALUES
('g1000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-00000000000a', 'mensalidade',
 (date_trunc('month', current_date) - interval '1 month')::date,
 (date_trunc('month', current_date) - interval '1 month')::date + 5, 1000, 'paga', 1000,
 (date_trunc('month', current_date) - interval '1 month')::date + 5);
INSERT INTO public.client_charge_disbursements(
  id, client_charge_id, client_id, category, amount, description, referral_partner_id, operation_cost_id,
  paid_at, due_date, commission_disbursement_kind, charge_competence_month
) VALUES
('h2000000-0000-4000-8000-000000000005', 'g1000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-00000000000a', 'comissao', 149.00,
 'Fixo pré RPC', 'b0000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-00000000000b', NULL,
 date_trunc('month', current_date)::date + 9, 'fixed_monthly',
 date_trunc('month', (date_trunc('month', current_date) - interval '1 month'))::date);

SELECT 'CHECK recalc_single_cost_rpc ' || CASE
  WHEN (public.recalculate_pending_partner_commission_disbursements_for_cost('f0000000-0000-4000-8000-00000000000b'::uuid)
    ->> 'pending_disbursements_recalculated')::int >= 1
    AND (SELECT amount FROM public.client_charge_disbursements WHERE id = 'h2000000-0000-4000-8000-000000000005') = 150.00
  THEN 'PASS' ELSE 'FAIL'
END;