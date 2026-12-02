-- Bateria: pagamento de comissão marcado na despesa do recebimento deve aparecer como pago
-- na ficha do parceiro (partner_portal_snapshot_for_admin) e no portal (partner_portal_snapshot).
-- Dados sintéticos; datas relativas a current_date (mês do cliente = M-2, pagamento do cliente = M-1).
\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

INSERT INTO auth.users(id,email) VALUES
('11111111-1111-4111-8111-111111111111','admin@pcp.invalid'),
('44444444-4444-4444-8444-444444444444','partner@pcp.invalid'),
('55555555-5555-4555-8555-555555555555','partner-other@pcp.invalid');
INSERT INTO public.profiles(id,role) VALUES
('11111111-1111-4111-8111-111111111111','admin'),
('44444444-4444-4444-8444-444444444444','partner'),
('55555555-5555-4555-8555-555555555555','partner')
ON CONFLICT(id) DO UPDATE SET role=excluded.role;

INSERT INTO public.referral_partners(id,name,profile_id,commission_payment_day) VALUES
('a0000000-0000-4000-8000-000000000001','SYN PARTNER','44444444-4444-4444-8444-444444444444',10),
('a0000000-0000-4000-8000-000000000002','SYN OTHER','55555555-5555-4555-8555-555555555555',5);

-- Cliente A: operação ativa. Cliente B: operação concluída (fora das projeções).
INSERT INTO public.clients(id,name,slug) VALUES
('c0000000-0000-4000-8000-00000000000a','SYN CLIENT A','syn-client-a'),
('c0000000-0000-4000-8000-00000000000b','SYN CLIENT B','syn-client-b');
INSERT INTO public.operations(id,client_id,product_line,name,status) VALUES
('0b000000-0000-4000-8000-00000000000a','c0000000-0000-4000-8000-00000000000a','core','SYN OP A','em_operacao'),
('0b000000-0000-4000-8000-00000000000b','c0000000-0000-4000-8000-00000000000b','core','SYN OP B','concluida');
INSERT INTO public.operation_financials(operation_id,monthly_recurring_revenue,tax_rate_pct) VALUES
('0b000000-0000-4000-8000-00000000000a',1000,10),
('0b000000-0000-4000-8000-00000000000b',1000,10);
INSERT INTO public.partner_referrals(partner_id,client_id) VALUES
('a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-00000000000a'),
('a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-00000000000b');

-- Custo de comissão 10% (mensal), começou em M-3.
INSERT INTO public.operation_costs(id,operation_id,label,category,recurrence,commission_percent,amount,started_at,referral_partner_id) VALUES
('0c000000-0000-4000-8000-00000000000a','0b000000-0000-4000-8000-00000000000a','Comissão SYN','comissoes','mensal',10,NULL,
 (date_trunc('month',current_date) - interval '3 months')::date,'a0000000-0000-4000-8000-000000000001'),
('0c000000-0000-4000-8000-00000000000b','0b000000-0000-4000-8000-00000000000b','Comissão SYN B','comissoes','mensal',10,NULL,
 (date_trunc('month',current_date) - interval '3 months')::date,'a0000000-0000-4000-8000-000000000001');

-- C1: competência M-2, cliente pagou em M-1 dia 5. C2: competência M-1, pago em M-1 dia 7.
INSERT INTO public.client_charges(id,client_id,operation_id,charge_type,competence,due_date,amount,status,paid_amount,paid_at) VALUES
('cc000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-00000000000a','0b000000-0000-4000-8000-00000000000a','avulsa',
 (date_trunc('month',current_date) - interval '2 months')::date,
 (date_trunc('month',current_date) - interval '1 month')::date + 4, 1000,'paga',1000,
 (date_trunc('month',current_date) - interval '1 month')::date + 4),
('cc000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-00000000000a','0b000000-0000-4000-8000-00000000000a','avulsa',
 (date_trunc('month',current_date) - interval '1 month')::date,
 (date_trunc('month',current_date) - interval '1 month')::date + 9, 1000,'paga',1000,
 (date_trunc('month',current_date) - interval '1 month')::date + 6);

-- D1 = caso Health: comissão (1000 - 6%) * 10% = 94,00, paga ao parceiro em M-1 dia 28.
INSERT INTO public.client_charge_disbursements(id,client_charge_id,client_id,category,amount,description,referral_partner_id,operation_cost_id,paid_at,due_date) VALUES
('dd000000-0000-4000-8000-000000000001','cc000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-00000000000a','comissao',94.00,'Comissão SYN',
 'a0000000-0000-4000-8000-000000000001','0c000000-0000-4000-8000-00000000000a',
 (date_trunc('month',current_date) - interval '1 month')::date + 27,
 date_trunc('month',current_date)::date + 9),
('dd000000-0000-4000-8000-000000000002','cc000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-00000000000a','comissao',94.00,'Comissão SYN',
 'a0000000-0000-4000-8000-000000000001','0c000000-0000-4000-8000-00000000000a',NULL,
 date_trunc('month',current_date)::date + 9);

CREATE TEMP TABLE pcp_expect AS SELECT
  to_char(date_trunc('month',current_date) - interval '2 months','YYYY-MM') AS p_c1,
  to_char(date_trunc('month',current_date) - interval '1 month','YYYY-MM') AS p_c2,
  ((date_trunc('month',current_date) - interval '1 month')::date + 27)::text AS paid_d1,
  (date_trunc('month',current_date)::date + 9)::text AS due_next;
GRANT SELECT ON pcp_expect TO authenticated;

CREATE OR REPLACE FUNCTION pg_temp.snap_admin() RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  r := public.partner_portal_snapshot_for_admin('a0000000-0000-4000-8000-000000000001'::uuid, 18);
  EXECUTE 'RESET ROLE';
  RETURN r;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.snap_partner(p_sub text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub',p_sub,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  r := public.partner_portal_snapshot(18);
  EXECUTE 'RESET ROLE';
  RETURN r;
END $$;
-- Linhas do cliente A de um snapshot.
CREATE OR REPLACE FUNCTION pg_temp.lines(s jsonb, client text) RETURNS SETOF jsonb LANGUAGE sql AS $$
  SELECT l FROM jsonb_array_elements(s->'referrals') r, jsonb_array_elements(r->'lines') l
  WHERE r->>'clientId' = client;
$$;

\echo === Caso Health: despesa paga na cobrança
BEGIN;
WITH s AS (SELECT pg_temp.snap_admin() AS j), e AS (SELECT * FROM pcp_expect),
l AS (SELECT x FROM s, e, pg_temp.lines(s.j,'c0000000-0000-4000-8000-00000000000a') x WHERE x->>'period' = e.p_c1)
SELECT 'CHECK admin_paid_line_shows_paid ' || CASE WHEN count(*) = 1
  AND bool_and((x->>'paidAmount')::numeric = 94 AND (x->>'pendingAmount')::numeric = 0)
  THEN 'PASS' ELSE 'FAIL ' || coalesce(jsonb_agg(x)::text,'[]') END FROM l;
WITH s AS (SELECT pg_temp.snap_admin() AS j), e AS (SELECT * FROM pcp_expect),
l AS (SELECT x FROM s, e, pg_temp.lines(s.j,'c0000000-0000-4000-8000-00000000000a') x WHERE x->>'period' = e.p_c1)
SELECT 'CHECK admin_paid_line_has_paid_date ' || CASE WHEN count(*) = 1
  AND bool_and(x->>'paidAt' = (SELECT paid_d1 FROM pcp_expect) AND x->>'dueDate' IS NULL)
  THEN 'PASS' ELSE 'FAIL ' || coalesce(jsonb_agg(x)::text,'[]') END FROM l;
WITH s AS (SELECT pg_temp.snap_admin() AS j), e AS (SELECT * FROM pcp_expect),
l AS (SELECT x FROM s, e, pg_temp.lines(s.j,'c0000000-0000-4000-8000-00000000000a') x WHERE x->>'period' = e.p_c2)
SELECT 'CHECK admin_unpaid_line_pending_due_next_month ' || CASE WHEN count(*) = 1
  AND bool_and((x->>'paidAmount')::numeric = 0 AND (x->>'pendingAmount')::numeric = 94
    AND x->>'dueDate' = (SELECT due_next FROM pcp_expect) AND x->>'paidAt' IS NULL)
  THEN 'PASS' ELSE 'FAIL ' || coalesce(jsonb_agg(x)::text,'[]') END FROM l;
WITH s AS (SELECT pg_temp.snap_admin() AS j)
SELECT 'CHECK admin_totals ' || CASE WHEN (j->'totals'->>'paid')::numeric = 94
  AND (j->'totals'->>'pending')::numeric = 94 AND (j->'totals'->>'due')::numeric = 188
  THEN 'PASS' ELSE 'FAIL ' || (j->'totals')::text END FROM s;
WITH s AS (SELECT pg_temp.snap_admin() AS j)
SELECT 'CHECK admin_no_projection_for_inactive_operation ' || CASE WHEN NOT EXISTS (
  SELECT 1 FROM pg_temp.lines(j,'c0000000-0000-4000-8000-00000000000b'))
  THEN 'PASS' ELSE 'FAIL ' || (SELECT jsonb_agg(x)::text FROM pg_temp.lines(j,'c0000000-0000-4000-8000-00000000000b') x) END FROM s;
COMMIT;

\echo === Portal /parceiro (login do parceiro)
BEGIN;
WITH s AS (SELECT pg_temp.snap_partner('44444444-4444-4444-8444-444444444444') AS j), e AS (SELECT * FROM pcp_expect),
l AS (SELECT x FROM s, e, pg_temp.lines(s.j,'c0000000-0000-4000-8000-00000000000a') x WHERE x->>'period' = e.p_c1)
SELECT 'CHECK portal_paid_line_shows_paid_with_date ' || CASE WHEN count(*) = 1
  AND bool_and((x->>'paidAmount')::numeric = 94 AND (x->>'pendingAmount')::numeric = 0
    AND x->>'paidAt' = (SELECT paid_d1 FROM pcp_expect))
  THEN 'PASS' ELSE 'FAIL ' || coalesce(jsonb_agg(x)::text,'[]') END FROM l;
WITH s AS (SELECT pg_temp.snap_partner('55555555-5555-4555-8555-555555555555') AS j)
SELECT 'CHECK portal_other_partner_sees_nothing ' || CASE WHEN jsonb_array_length(j->'referrals') = 0
  AND (j->'totals'->>'due')::numeric = 0 THEN 'PASS' ELSE 'FAIL ' || j::text END FROM s;
COMMIT;

\echo === Despesa paga sem parceiro gravado, mas ligada ao custo do parceiro
UPDATE public.client_charge_disbursements SET referral_partner_id = NULL
 WHERE id = 'dd000000-0000-4000-8000-000000000001';
BEGIN;
WITH s AS (SELECT pg_temp.snap_admin() AS j), e AS (SELECT * FROM pcp_expect),
l AS (SELECT x FROM s, e, pg_temp.lines(s.j,'c0000000-0000-4000-8000-00000000000a') x WHERE x->>'period' = e.p_c1)
SELECT 'CHECK admin_paid_via_operation_cost_partner ' || CASE WHEN count(*) = 1
  AND bool_and((x->>'paidAmount')::numeric = 94 AND (x->>'pendingAmount')::numeric = 0)
  THEN 'PASS' ELSE 'FAIL ' || coalesce(jsonb_agg(x)::text,'[]') END FROM l;
COMMIT;
UPDATE public.client_charge_disbursements SET referral_partner_id = 'a0000000-0000-4000-8000-000000000001'
 WHERE id = 'dd000000-0000-4000-8000-000000000001';

\echo === Desfazer pagamento na cobrança volta a pendente
UPDATE public.client_charge_disbursements SET paid_at = NULL WHERE id = 'dd000000-0000-4000-8000-000000000001';
BEGIN;
WITH s AS (SELECT pg_temp.snap_admin() AS j), e AS (SELECT * FROM pcp_expect),
l AS (SELECT x FROM s, e, pg_temp.lines(s.j,'c0000000-0000-4000-8000-00000000000a') x WHERE x->>'period' = e.p_c1)
SELECT 'CHECK admin_undo_back_to_pending ' || CASE WHEN count(*) = 1
  AND bool_and((x->>'paidAmount')::numeric = 0 AND (x->>'pendingAmount')::numeric = 94
    AND x->>'paidAt' IS NULL AND x->>'dueDate' = (SELECT due_next FROM pcp_expect))
  THEN 'PASS' ELSE 'FAIL ' || coalesce(jsonb_agg(x)::text,'[]') END FROM l;
WITH s AS (SELECT pg_temp.snap_partner('44444444-4444-4444-8444-444444444444') AS j), e AS (SELECT * FROM pcp_expect),
l AS (SELECT x FROM s, e, pg_temp.lines(s.j,'c0000000-0000-4000-8000-00000000000a') x WHERE x->>'period' = e.p_c1)
SELECT 'CHECK portal_undo_back_to_pending ' || CASE WHEN count(*) = 1
  AND bool_and((x->>'paidAmount')::numeric = 0 AND (x->>'pendingAmount')::numeric = 94 AND x->>'paidAt' IS NULL)
  THEN 'PASS' ELSE 'FAIL ' || coalesce(jsonb_agg(x)::text,'[]') END FROM l;
COMMIT;

\echo === Projeção legada (sem despesa no recebimento): 6% fixo, só operação ativa
DELETE FROM public.client_charge_disbursements;
BEGIN;
-- (1000 - 6%) * 10% = 94,00 (não usa o imposto real de 10% da operação)
WITH s AS (SELECT pg_temp.snap_admin() AS j)
SELECT 'CHECK legacy_projection_uses_fixed_6pct ' || CASE WHEN count(*) > 0
  AND bool_and((x->>'dueAmount')::numeric = 94)
  THEN 'PASS' ELSE 'FAIL ' || coalesce(jsonb_agg(x)::text,'[]') END
FROM s, pg_temp.lines(s.j,'c0000000-0000-4000-8000-00000000000a') x WHERE x->>'kind' = 'recurso_mensal';
WITH s AS (SELECT pg_temp.snap_admin() AS j)
SELECT 'CHECK legacy_no_projection_for_inactive_operation ' || CASE WHEN NOT EXISTS (
  SELECT 1 FROM pg_temp.lines(j,'c0000000-0000-4000-8000-00000000000b'))
  THEN 'PASS' ELSE 'FAIL' END FROM s;
COMMIT;

\echo === Permissões
SELECT 'CHECK anon_cannot_execute_snapshots ' || CASE
  WHEN NOT has_function_privilege('anon','public.partner_portal_snapshot_for_admin(uuid,integer)','EXECUTE')
   AND NOT has_function_privilege('anon','public.partner_portal_snapshot(integer)','EXECUTE')
  THEN 'PASS' ELSE 'FAIL(anon can execute)' END;
CREATE OR REPLACE FUNCTION pg_temp.try_admin_rpc_as(p_sub text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub',p_sub,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM public.partner_portal_snapshot_for_admin('a0000000-0000-4000-8000-000000000001'::uuid, 18);
  RETURN 'allowed';
EXCEPTION WHEN insufficient_privilege THEN RETURN 'forbidden';
END $$;
BEGIN;
SELECT 'CHECK partner_cannot_call_admin_rpc ' || CASE WHEN pg_temp.try_admin_rpc_as('44444444-4444-4444-8444-444444444444') = 'forbidden'
  THEN 'PASS' ELSE 'FAIL(allowed)' END;
ROLLBACK;
SELECT 'CHECK core_not_callable_by_clients ' || CASE
  WHEN to_regprocedure('public._partner_commission_snapshot(uuid,integer)') IS NULL THEN 'FAIL(core missing)'
  WHEN has_function_privilege('authenticated','public._partner_commission_snapshot(uuid,integer)','EXECUTE')
    OR has_function_privilege('anon','public._partner_commission_snapshot(uuid,integer)','EXECUTE')
  THEN 'FAIL(core executable)' ELSE 'PASS' END;
