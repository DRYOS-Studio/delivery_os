-- Comissão de parceiro: pagamento marcado na despesa do recebimento aparece como pago
-- na ficha do parceiro (/admin/parceiros/[id]) e no portal (/parceiro).
--
-- Por quê:
--   * As duas RPCs eram cópias manuais do mesmo SQL (20261130120100, 20261130120200,
--     20261130140000) e já regrediram uma vez: reaplicar 20261129180000 fora de ordem
--     recoloca a versão antiga, que só lê partner_commission_payouts e ignora
--     client_charge_disbursements.paid_at → "Já pago R$ 0,00" com a despesa paga.
--     Agora as duas chamam um núcleo único (_partner_commission_snapshot).
--   * Despesa de comissão cujo parceiro está só no custo da operação
--     (referral_partner_id nulo, operation_cost_id preenchido) passa a contar para o parceiro.
--   * Cada linha expõe paidAt (data do pagamento ao parceiro).
--
-- Regras mantidas:
--   * vencimento = dia de pagamento do parceiro no mês seguinte ao mês em que o cliente pagou
--     (partner_commission_payment_due_date(dia, mês de client_charges.paid_at));
--   * base líquida com 6% fixos (despesa já gravada com 6% pelo app; a projeção legada por
--     custo passa a usar 6% fixos em vez do imposto real da operação);
--   * só operações ativas (não arquivadas, status em_construcao/em_operacao/janela_critica)
--     entram na projeção legada por custo — mesmo critério do financeiro.
--
-- Aditiva: CREATE OR REPLACE nas RPCs existentes (mesma assinatura e mesmo shape JSON, com o
-- campo novo paidAt), função interna nova e REVOKE de execução direta. Não altera tabelas.

CREATE OR REPLACE FUNCTION public._partner_commission_snapshot(
  p_partner_id uuid,
  p_months_back integer DEFAULT 12
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_from date;
  v_result jsonb;
BEGIN
  IF p_partner_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.referral_partners rp
    WHERE rp.id = p_partner_id AND rp.archived_at IS NULL
  ) THEN
    RETURN jsonb_build_object(
      'partner', NULL,
      'totals', jsonb_build_object('due', 0, 'paid', 0, 'pending', 0),
      'nextPayment', jsonb_build_object('date', NULL, 'total', 0),
      'referrals', '[]'::jsonb
    );
  END IF;

  v_from := (date_trunc('month', current_date) - (GREATEST(p_months_back, 1) - 1) * interval '1 month')::date;

  WITH partner AS (
    SELECT id, name, commission_payment_day
    FROM public.referral_partners WHERE id = p_partner_id
  ),
  referrals AS (
    SELECT
      pr.id AS referral_id,
      pr.client_id,
      pr.operation_id,
      c.name AS client_name,
      c.journey_status::text AS journey_status
    FROM public.partner_referrals pr
    JOIN public.clients c ON c.id = pr.client_id
    WHERE pr.partner_id = p_partner_id
      AND c.archived_at IS NULL
  ),
  -- Despesas de comissão do parceiro: vínculo direto ou pelo custo de comissão da operação.
  partner_disbursements AS (
    SELECT
      d.id,
      d.client_id,
      d.client_charge_id,
      d.amount,
      d.description,
      d.paid_at
    FROM public.client_charge_disbursements d
    LEFT JOIN public.operation_costs oc ON oc.id = d.operation_cost_id
    WHERE d.category = 'comissao'::public.client_charge_disbursement_category
      AND COALESCE(d.referral_partner_id, oc.referral_partner_id) = p_partner_id
  ),
  clients_with_receipt_commission AS (
    SELECT DISTINCT pd.client_id FROM partner_disbursements pd
  ),
  receipt_commission AS (
    SELECT
      r.referral_id,
      r.client_id,
      'recebimento_comissao'::text AS kind,
      COALESCE(NULLIF(trim(pd.description), ''), 'Comissão do recebimento') AS label,
      date_trunc('month', cc.competence)::date AS competence,
      date_trunc('month', cc.paid_at)::date AS generating_month,
      pd.amount::numeric AS due_amount,
      CASE WHEN pd.paid_at IS NOT NULL THEN pd.amount ELSE 0::numeric END AS paid_amount,
      pd.paid_at AS paid_at
    FROM referrals r
    JOIN partner_disbursements pd ON pd.client_id = r.client_id
    JOIN public.client_charges cc ON cc.id = pd.client_charge_id
    WHERE date_trunc('month', cc.competence)::date >= v_from
      AND cc.status <> 'cancelada'::public.client_charge_status
  ),
  recurring_due AS (
    SELECT
      r.referral_id,
      r.client_id,
      'recurso_mensal'::text AS kind,
      oc.label,
      gs.competence::date AS competence,
      gs.competence::date AS generating_month,
      public._partner_commission_amount_for_cost(
        oc.commission_percent,
        oc.amount,
        ofi.monthly_recurring_revenue,
        6::numeric
      ) AS due_amount
    FROM referrals r
    JOIN public.operation_costs oc
      ON oc.referral_partner_id = p_partner_id
     AND oc.category = 'comissoes'::public.operation_cost_category
     AND oc.recurrence = 'mensal'::public.cost_recurrence
     AND oc.voided_at IS NULL
     AND (
       (r.operation_id IS NULL AND oc.operation_id IN (
         SELECT o.id FROM public.operations o WHERE o.client_id = r.client_id
       ))
       OR oc.operation_id = r.operation_id
     )
    JOIN public.operations op
      ON op.id = oc.operation_id
     AND op.archived_at IS NULL
     AND op.status IN (
       'em_construcao'::public.operation_status,
       'em_operacao'::public.operation_status,
       'janela_critica'::public.operation_status
     )
    JOIN public.operation_financials ofi ON ofi.operation_id = oc.operation_id
    CROSS JOIN LATERAL generate_series(
      GREATEST(date_trunc('month', oc.started_at)::date, v_from),
      date_trunc('month', current_date)::date,
      interval '1 month'
    ) AS gs(competence)
    WHERE gs.competence::date >= date_trunc('month', oc.started_at)::date
      AND (oc.ended_at IS NULL OR gs.competence::date <= date_trunc('month', oc.ended_at)::date)
      AND NOT EXISTS (
        SELECT 1 FROM clients_with_receipt_commission cw WHERE cw.client_id = r.client_id
      )
  ),
  onetime_due AS (
    SELECT
      r.referral_id,
      r.client_id,
      'indicacao_unica'::text AS kind,
      cac.description AS label,
      date_trunc('month', cac.spent_on)::date AS competence,
      date_trunc('month', cac.spent_on)::date AS generating_month,
      cac.amount::numeric AS due_amount
    FROM referrals r
    JOIN public.client_acquisition_costs cac
      ON cac.client_id = r.client_id
     AND cac.referral_partner_id = p_partner_id
     AND cac.category = 'comissao_indicacao'::public.client_acquisition_cost_category
    WHERE cac.spent_on >= v_from
      AND NOT EXISTS (
        SELECT 1 FROM clients_with_receipt_commission cw WHERE cw.client_id = r.client_id
      )
  ),
  manual_payouts AS (
    SELECT p.client_id, p.competence, p.amount, p.paid_on, p.notes
    FROM public.partner_commission_payouts p
    WHERE p.partner_id = p_partner_id
      AND p.source_charge_disbursement_id IS NULL
  ),
  receipt_lines AS (
    SELECT
      rc.referral_id,
      rc.client_id,
      rc.kind,
      rc.label,
      to_char(rc.competence, 'YYYY-MM') AS period,
      rc.competence,
      ROUND(rc.due_amount::numeric, 2) AS due_amount,
      ROUND(rc.paid_amount::numeric, 2) AS paid_amount,
      ROUND(GREATEST(rc.due_amount - rc.paid_amount, 0)::numeric, 2) AS pending_amount,
      public.partner_commission_payment_due_date(
        (SELECT commission_payment_day FROM partner),
        rc.generating_month
      ) AS payment_due_date,
      rc.paid_at
    FROM receipt_commission rc
  ),
  legacy_raw AS (
    SELECT * FROM recurring_due
    UNION ALL
    SELECT * FROM onetime_due
  ),
  legacy_lines AS (
    SELECT
      d.referral_id,
      d.client_id,
      d.kind,
      d.label,
      to_char(d.competence, 'YYYY-MM') AS period,
      d.competence,
      ROUND(d.due_amount::numeric, 2) AS due_amount,
      ROUND(COALESCE(pa.paid_amount, 0)::numeric, 2) AS paid_amount,
      ROUND(GREATEST(d.due_amount - COALESCE(pa.paid_amount, 0), 0)::numeric, 2) AS pending_amount,
      public.partner_commission_payment_due_date(
        (SELECT commission_payment_day FROM partner),
        d.generating_month
      ) AS payment_due_date,
      pa.last_paid_on AS paid_at
    FROM legacy_raw d
    LEFT JOIN (
      SELECT client_id, competence, SUM(amount) AS paid_amount, MAX(paid_on) AS last_paid_on
      FROM manual_payouts
      GROUP BY client_id, competence
    ) pa
      ON pa.client_id = d.client_id
     AND pa.competence = date_trunc('month', d.competence)::date
  ),
  manual_lines AS (
    SELECT
      r.referral_id,
      m.client_id,
      'ajuste_manual'::text AS kind,
      COALESCE(NULLIF(trim(m.notes), ''), 'Ajuste manual') AS label,
      to_char(m.competence, 'YYYY-MM') AS period,
      date_trunc('month', m.competence)::date AS competence,
      0::numeric AS due_amount,
      ROUND(m.amount::numeric, 2) AS paid_amount,
      0::numeric AS pending_amount,
      NULL::date AS payment_due_date,
      m.paid_on AS paid_at
    FROM manual_payouts m
    JOIN referrals r ON r.client_id = m.client_id
    WHERE m.competence >= v_from
  ),
  lines AS (
    SELECT * FROM receipt_lines
    UNION ALL
    SELECT * FROM legacy_lines
    UNION ALL
    SELECT * FROM manual_lines
  ),
  referrals_json AS (
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'referralId', r.referral_id,
          'clientId', r.client_id,
          'clientName', r.client_name,
          'journeyStatus', r.journey_status,
          'lines', COALESCE(
            (
              SELECT jsonb_agg(
                jsonb_build_object(
                  'kind', l.kind,
                  'label', l.label,
                  'period', l.period,
                  'dueAmount', l.due_amount,
                  'paidAmount', l.paid_amount,
                  'pendingAmount', l.pending_amount,
                  'dueDate', CASE
                    WHEN l.pending_amount > 0 AND l.kind <> 'ajuste_manual'
                    THEN l.payment_due_date
                    ELSE NULL
                  END,
                  'paidAt', CASE WHEN l.paid_amount > 0 THEN l.paid_at ELSE NULL END
                )
                ORDER BY l.competence DESC, l.label
              )
              FROM lines l
              WHERE l.referral_id = r.referral_id
            ),
            '[]'::jsonb
          )
        )
        ORDER BY r.client_name
      ),
      '[]'::jsonb
    ) AS referrals
    FROM referrals r
  ),
  totals AS (
    SELECT
      COALESCE(SUM(due_amount), 0) AS due,
      COALESCE(SUM(paid_amount), 0) AS paid,
      COALESCE(SUM(pending_amount), 0) AS pending
    FROM lines
  ),
  next_pay AS (
    SELECT
      l.payment_due_date AS pay_date,
      ROUND(SUM(l.pending_amount)::numeric, 2) AS pay_total
    FROM lines l
    WHERE l.pending_amount > 0
      AND l.payment_due_date IS NOT NULL
      AND l.kind <> 'ajuste_manual'::text
    GROUP BY l.payment_due_date
    ORDER BY l.payment_due_date
    LIMIT 1
  )
  SELECT jsonb_build_object(
    'partner', (
      SELECT jsonb_build_object(
        'id', id,
        'name', name,
        'commissionPaymentDay', commission_payment_day
      ) FROM partner
    ),
    'totals', (SELECT jsonb_build_object('due', due, 'paid', paid, 'pending', pending) FROM totals),
    'nextPayment', COALESCE(
      (SELECT jsonb_build_object('date', np.pay_date, 'total', np.pay_total) FROM next_pay np),
      jsonb_build_object('date', NULL, 'total', 0)
    ),
    'referrals', (SELECT referrals FROM referrals_json)
  )
  INTO v_result;

  RETURN v_result;
END;
$$;

-- Núcleo só é chamado pelas RPCs abaixo (SECURITY DEFINER). Supabase concede EXECUTE a
-- anon/authenticated por padrão em funções novas do schema public: revogar explicitamente.
REVOKE ALL ON FUNCTION public._partner_commission_snapshot(uuid, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public._partner_commission_snapshot(uuid, integer) FROM anon, authenticated;

COMMENT ON FUNCTION public._partner_commission_snapshot(uuid, integer) IS
  'comercial: núcleo único do snapshot de comissões (portal /parceiro e ficha admin). Pagamento = client_charge_disbursements.paid_at. Não chamar direto.';

-- ── Snapshot (parceiro logado) ───────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.partner_portal_snapshot(
  p_months_back integer DEFAULT 12
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_partner() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN public._partner_commission_snapshot(public.current_referral_partner_id(), p_months_back);
END;
$$;

REVOKE ALL ON FUNCTION public.partner_portal_snapshot(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.partner_portal_snapshot(integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.partner_portal_snapshot(integer) TO authenticated;

COMMENT ON FUNCTION public.partner_portal_snapshot(integer) IS
  'portal parceiro: comissões (pago = despesa do recebimento com paid_at), legado custos/CAC sem despesa, ajustes manuais. Núcleo: _partner_commission_snapshot.';

-- ── Snapshot admin (ficha do parceiro) ───────────────────────────────────────

CREATE OR REPLACE FUNCTION public.partner_portal_snapshot_for_admin(
  p_partner_id uuid,
  p_months_back integer DEFAULT 12
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN public._partner_commission_snapshot(p_partner_id, p_months_back);
END;
$$;

REVOKE ALL ON FUNCTION public.partner_portal_snapshot_for_admin(uuid, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.partner_portal_snapshot_for_admin(uuid, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.partner_portal_snapshot_for_admin(uuid, integer) TO authenticated;

COMMENT ON FUNCTION public.partner_portal_snapshot_for_admin(uuid, integer) IS
  'admin: mesmo shape do portal, para ficha /admin/parceiros — is_admin() obrigatório. Núcleo: _partner_commission_snapshot.';

-- Resíduo de 20261129180000 (SECURITY DEFINER, aceita qualquer partner_id): se ainda existir,
-- tira a execução direta de anon/authenticated. Não apaga nada.
DO $$
BEGIN
  IF to_regprocedure('public._partner_portal_snapshot_impl(uuid,integer)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public._partner_portal_snapshot_impl(uuid, integer) FROM PUBLIC, anon, authenticated';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
