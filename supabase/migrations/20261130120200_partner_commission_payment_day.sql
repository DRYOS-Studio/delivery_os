-- Dia de pagamento de comissão ao parceiro + vencimento mês seguinte ao fato gerador.
-- Atualiza RPC partner_portal_snapshot* com dueDate por linha e nextPayment.

ALTER TABLE public.referral_partners
  ADD COLUMN IF NOT EXISTS commission_payment_day smallint;

ALTER TABLE public.referral_partners
  DROP CONSTRAINT IF EXISTS chk_referral_partners_commission_payment_day;
ALTER TABLE public.referral_partners
  ADD CONSTRAINT chk_referral_partners_commission_payment_day
  CHECK (
    commission_payment_day IS NULL
    OR (commission_payment_day >= 1 AND commission_payment_day <= 31)
  );

COMMENT ON COLUMN public.referral_partners.commission_payment_day IS
  'comercial: dia do mês (1–31) para pagar comissões; vencimento = dia no mês seguinte ao fato gerador.';

CREATE OR REPLACE FUNCTION public.partner_commission_payment_due_date(
  p_payment_day smallint,
  p_generating_month date
)
RETURNS date
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_payment_day IS NULL OR p_generating_month IS NULL THEN NULL
    ELSE (
      WITH due_month AS (
        SELECT (date_trunc('month', p_generating_month)::date + interval '1 month')::date AS first_due
      ),
      last_day AS (
        SELECT (dm.first_due + interval '1 month - 1 day')::date AS last_due
        FROM due_month dm
      )
      SELECT (
        dm.first_due
        + (
          LEAST(
            p_payment_day::int,
            EXTRACT(day FROM ld.last_due)::int
          ) - 1
        ) * interval '1 day'
      )::date
      FROM due_month dm
      CROSS JOIN last_day ld
    )
  END;
$$;

COMMENT ON FUNCTION public.partner_commission_payment_due_date(smallint, date) IS
  'comercial: vencimento da comissão = payment_day no mês após p_generating_month (1º dia do mês do fato gerador).';


-- ── Snapshot (parceiro) ───────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.partner_portal_snapshot(
  p_months_back integer DEFAULT 12
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_partner_id uuid;
  v_from date;
  v_result jsonb;
BEGIN
  IF NOT public.is_partner() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_partner_id := public.current_referral_partner_id();
  IF v_partner_id IS NULL THEN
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
    FROM public.referral_partners WHERE id = v_partner_id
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
    WHERE pr.partner_id = v_partner_id
      AND c.archived_at IS NULL
  ),
  clients_with_receipt_commission AS (
    SELECT DISTINCT d.client_id
    FROM public.client_charge_disbursements d
    WHERE d.referral_partner_id = v_partner_id
      AND d.category = 'comissao'::public.client_charge_disbursement_category
  ),
  receipt_commission AS (
    SELECT
      r.referral_id,
      r.client_id,
      d.id AS source_id,
      'recebimento_comissao'::text AS kind,
      COALESCE(NULLIF(trim(d.description), ''), 'Comissão do recebimento') AS label,
      date_trunc('month', cc.competence)::date AS competence,
      date_trunc('month', cc.paid_at)::date AS generating_month,
      d.amount::numeric AS due_amount,
      CASE WHEN d.paid_at IS NOT NULL THEN d.amount ELSE 0::numeric END AS paid_amount
    FROM referrals r
    JOIN public.client_charge_disbursements d
      ON d.client_id = r.client_id
     AND d.referral_partner_id = v_partner_id
     AND d.category = 'comissao'::public.client_charge_disbursement_category
    JOIN public.client_charges cc ON cc.id = d.client_charge_id
    WHERE date_trunc('month', cc.competence)::date >= v_from
      AND cc.status <> 'cancelada'::public.client_charge_status
  ),
  recurring_due AS (
    SELECT
      r.referral_id,
      r.client_id,
      oc.id AS source_id,
      'recurso_mensal'::text AS kind,
      oc.label,
      gs.competence::date AS competence,
      gs.competence::date AS generating_month,
      public._partner_commission_amount_for_cost(
        oc.commission_percent,
        oc.amount,
        ofi.monthly_recurring_revenue,
        ofi.tax_rate_pct
      ) AS due_amount
    FROM referrals r
    JOIN public.operation_costs oc
      ON oc.referral_partner_id = v_partner_id
     AND oc.category = 'comissoes'::public.operation_cost_category
     AND oc.recurrence = 'mensal'::public.cost_recurrence
     AND oc.voided_at IS NULL
     AND (
       r.operation_id IS NULL AND oc.operation_id IN (
         SELECT o.id FROM public.operations o WHERE o.client_id = r.client_id AND o.archived_at IS NULL
       )
       OR oc.operation_id = r.operation_id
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
        SELECT 1 FROM clients_with_receipt_commission cw
        WHERE cw.client_id = r.client_id
      )
  ),
  onetime_due AS (
    SELECT
      r.referral_id,
      r.client_id,
      cac.id AS source_id,
      'indicacao_unica'::text AS kind,
      cac.description AS label,
      date_trunc('month', cac.spent_on)::date AS competence,
      date_trunc('month', cac.spent_on)::date AS generating_month,
      cac.amount::numeric AS due_amount
    FROM referrals r
    JOIN public.client_acquisition_costs cac
      ON cac.client_id = r.client_id
     AND cac.referral_partner_id = v_partner_id
     AND cac.category = 'comissao_indicacao'::public.client_acquisition_cost_category
    WHERE cac.spent_on >= v_from
      AND NOT EXISTS (
        SELECT 1 FROM clients_with_receipt_commission cw
        WHERE cw.client_id = r.client_id
      )
  ),
  manual_paid AS (
    SELECT
      p.id,
      p.client_id,
      p.competence,
      p.amount,
      COALESCE(NULLIF(trim(p.notes), ''), 'Ajuste manual') AS label
    FROM public.partner_commission_payouts p
    WHERE p.partner_id = v_partner_id
      AND p.source_charge_disbursement_id IS NULL
      AND p.competence >= v_from
  ),
  receipt_lines AS (
    SELECT
      referral_id,
      client_id,
      kind,
      label,
      competence,
      generating_month,
      ROUND(due_amount::numeric, 2) AS due_amount,
      ROUND(paid_amount::numeric, 2) AS paid_amount,
      ROUND(GREATEST(due_amount - paid_amount, 0)::numeric, 2) AS pending_amount,
      public.partner_commission_payment_due_date(
        (SELECT commission_payment_day FROM partner),
        generating_month
      ) AS payment_due_date
    FROM receipt_commission
  ),
  legacy_raw AS (
    SELECT * FROM recurring_due
    UNION ALL
    SELECT referral_id, client_id, source_id, kind, label, competence, generating_month, due_amount FROM onetime_due
  ),
  legacy_with_payout AS (
    SELECT
      d.referral_id,
      d.client_id,
      d.kind,
      d.label,
      to_char(d.competence, 'YYYY-MM') AS period,
      d.competence,
      d.generating_month,
      ROUND(d.due_amount::numeric, 2) AS due_amount,
      ROUND(COALESCE(pa.paid_amount, 0)::numeric, 2) AS paid_amount,
      ROUND(GREATEST(d.due_amount - COALESCE(pa.paid_amount, 0), 0)::numeric, 2) AS pending_amount,
      public.partner_commission_payment_due_date(
        (SELECT commission_payment_day FROM partner),
        d.generating_month
      ) AS payment_due_date
    FROM legacy_raw d
    LEFT JOIN (
      SELECT client_id, competence, SUM(amount) AS paid_amount
      FROM public.partner_commission_payouts
      WHERE partner_id = v_partner_id
        AND source_charge_disbursement_id IS NULL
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
      m.label,
      to_char(m.competence, 'YYYY-MM') AS period,
      date_trunc('month', m.competence)::date AS competence,
      date_trunc('month', m.competence)::date AS generating_month,
      0::numeric AS due_amount,
      ROUND(m.amount::numeric, 2) AS paid_amount,
      0::numeric AS pending_amount,
      NULL::date AS payment_due_date
    FROM manual_paid m
    JOIN referrals r ON r.client_id = m.client_id
  ),
  receipt_formatted AS (
    SELECT
      referral_id,
      client_id,
      kind,
      label,
      to_char(competence, 'YYYY-MM') AS period,
      competence,
      generating_month,
      due_amount,
      paid_amount,
      pending_amount,
      payment_due_date
    FROM receipt_lines
  ),
  lines AS (
    SELECT * FROM receipt_formatted
    UNION ALL
    SELECT * FROM legacy_with_payout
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
                  END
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

COMMENT ON FUNCTION public.partner_portal_snapshot(integer) IS
  'portal parceiro: comissões de recebimento (fonte principal), legado custos/CAC sem despesa de recebimento, ajustes manuais sem FK na despesa.';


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
DECLARE
  v_from date;
  v_result jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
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
  clients_with_receipt_commission AS (
    SELECT DISTINCT d.client_id
    FROM public.client_charge_disbursements d
    WHERE d.referral_partner_id = p_partner_id
      AND d.category = 'comissao'::public.client_charge_disbursement_category
  ),
  receipt_commission AS (
    SELECT
      r.referral_id,
      r.client_id,
      d.id AS source_id,
      'recebimento_comissao'::text AS kind,
      COALESCE(NULLIF(trim(d.description), ''), 'Comissão do recebimento') AS label,
      date_trunc('month', cc.competence)::date AS competence,
      date_trunc('month', cc.paid_at)::date AS generating_month,
      d.amount::numeric AS due_amount,
      CASE WHEN d.paid_at IS NOT NULL THEN d.amount ELSE 0::numeric END AS paid_amount
    FROM referrals r
    JOIN public.client_charge_disbursements d
      ON d.client_id = r.client_id
     AND d.referral_partner_id = p_partner_id
     AND d.category = 'comissao'::public.client_charge_disbursement_category
    JOIN public.client_charges cc ON cc.id = d.client_charge_id
    WHERE date_trunc('month', cc.competence)::date >= v_from
      AND cc.status <> 'cancelada'::public.client_charge_status
  ),
  recurring_due AS (
    SELECT
      r.referral_id,
      r.client_id,
      oc.id AS source_id,
      'recurso_mensal'::text AS kind,
      oc.label,
      gs.competence::date AS competence,
      gs.competence::date AS generating_month,
      public._partner_commission_amount_for_cost(
        oc.commission_percent,
        oc.amount,
        ofi.monthly_recurring_revenue,
        ofi.tax_rate_pct
      ) AS due_amount
    FROM referrals r
    JOIN public.operation_costs oc
      ON oc.referral_partner_id = p_partner_id
     AND oc.category = 'comissoes'::public.operation_cost_category
     AND oc.recurrence = 'mensal'::public.cost_recurrence
     AND oc.voided_at IS NULL
     AND (
       r.operation_id IS NULL AND oc.operation_id IN (
         SELECT o.id FROM public.operations o WHERE o.client_id = r.client_id AND o.archived_at IS NULL
       )
       OR oc.operation_id = r.operation_id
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
      cac.id AS source_id,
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
  manual_paid AS (
    SELECT
      p.id,
      p.client_id,
      p.competence,
      p.amount,
      COALESCE(NULLIF(trim(p.notes), ''), 'Ajuste manual') AS label
    FROM public.partner_commission_payouts p
    WHERE p.partner_id = p_partner_id
      AND p.source_charge_disbursement_id IS NULL
      AND p.competence >= v_from
  ),
  receipt_lines AS (
    SELECT
      referral_id,
      client_id,
      kind,
      label,
      competence,
      generating_month,
      ROUND(due_amount::numeric, 2) AS due_amount,
      ROUND(paid_amount::numeric, 2) AS paid_amount,
      ROUND(GREATEST(due_amount - paid_amount, 0)::numeric, 2) AS pending_amount,
      public.partner_commission_payment_due_date(
        (SELECT commission_payment_day FROM partner),
        generating_month
      ) AS payment_due_date
    FROM receipt_commission
  ),
  legacy_raw AS (
    SELECT * FROM recurring_due
    UNION ALL
    SELECT referral_id, client_id, source_id, kind, label, competence, generating_month, due_amount FROM onetime_due
  ),
  legacy_with_payout AS (
    SELECT
      d.referral_id,
      d.client_id,
      d.kind,
      d.label,
      to_char(d.competence, 'YYYY-MM') AS period,
      d.competence,
      d.generating_month,
      ROUND(d.due_amount::numeric, 2) AS due_amount,
      ROUND(COALESCE(pa.paid_amount, 0)::numeric, 2) AS paid_amount,
      ROUND(GREATEST(d.due_amount - COALESCE(pa.paid_amount, 0), 0)::numeric, 2) AS pending_amount,
      public.partner_commission_payment_due_date(
        (SELECT commission_payment_day FROM partner),
        d.generating_month
      ) AS payment_due_date
    FROM legacy_raw d
    LEFT JOIN (
      SELECT client_id, competence, SUM(amount) AS paid_amount
      FROM public.partner_commission_payouts
      WHERE partner_id = p_partner_id
        AND source_charge_disbursement_id IS NULL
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
      m.label,
      to_char(m.competence, 'YYYY-MM') AS period,
      date_trunc('month', m.competence)::date AS competence,
      date_trunc('month', m.competence)::date AS generating_month,
      0::numeric AS due_amount,
      ROUND(m.amount::numeric, 2) AS paid_amount,
      0::numeric AS pending_amount,
      NULL::date AS payment_due_date
    FROM manual_paid m
    JOIN referrals r ON r.client_id = m.client_id
  ),
  receipt_formatted AS (
    SELECT
      referral_id,
      client_id,
      kind,
      label,
      to_char(competence, 'YYYY-MM') AS period,
      competence,
      generating_month,
      due_amount,
      paid_amount,
      pending_amount,
      payment_due_date
    FROM receipt_lines
  ),
  lines AS (
    SELECT * FROM receipt_formatted
    UNION ALL
    SELECT * FROM legacy_with_payout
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
                  END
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


REVOKE ALL ON FUNCTION public.partner_portal_snapshot_for_admin(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_portal_snapshot_for_admin(uuid, integer) TO authenticated;

COMMENT ON FUNCTION public.partner_portal_snapshot_for_admin(uuid, integer) IS
  'admin: mesmo shape do portal, para ficha /admin/parceiros — is_admin() obrigatório.';

NOTIFY pgrst, 'reload schema';