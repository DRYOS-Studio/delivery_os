-- Admin preview do portal: RPC por partner_id + refator do snapshot do parceiro.
-- Não altera tipos enum; só CREATE OR REPLACE em funções existentes.

CREATE OR REPLACE FUNCTION public._partner_portal_snapshot_impl(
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
  v_partner_id uuid;
  v_from date;
  v_result jsonb;
BEGIN
  v_partner_id := p_partner_id;
  IF v_partner_id IS NULL THEN
    RETURN jsonb_build_object(
      'partner', NULL,
      'totals', jsonb_build_object('due', 0, 'paid', 0, 'pending', 0),
      'referrals', '[]'::jsonb
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.referral_partners rp
    WHERE rp.id = v_partner_id AND rp.archived_at IS NULL
  ) THEN
    RETURN jsonb_build_object(
      'partner', NULL,
      'totals', jsonb_build_object('due', 0, 'paid', 0, 'pending', 0),
      'referrals', '[]'::jsonb
    );
  END IF;

  v_from := (date_trunc('month', current_date) - (GREATEST(p_months_back, 1) - 1) * interval '1 month')::date;

  WITH partner AS (
    SELECT id, name FROM public.referral_partners WHERE id = v_partner_id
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
  recurring_due AS (
    SELECT
      r.referral_id,
      r.client_id,
      oc.id AS source_id,
      'recurso_mensal'::text AS kind,
      oc.label,
      gs.competence::date AS competence,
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
  ),
  onetime_due AS (
    SELECT
      r.referral_id,
      r.client_id,
      cac.id AS source_id,
      'indicacao_unica'::text AS kind,
      cac.description AS label,
      date_trunc('month', cac.spent_on)::date AS competence,
      cac.amount::numeric AS due_amount
    FROM referrals r
    JOIN public.client_acquisition_costs cac
      ON cac.client_id = r.client_id
     AND cac.referral_partner_id = v_partner_id
     AND cac.category = 'comissao_indicacao'::public.client_acquisition_cost_category
    WHERE cac.spent_on >= v_from
  ),
  all_due AS (
    SELECT * FROM recurring_due
    UNION ALL
    SELECT * FROM onetime_due
  ),
  paid AS (
    SELECT
      p.client_id,
      p.competence,
      SUM(p.amount) AS paid_amount
    FROM public.partner_commission_payouts p
    WHERE p.partner_id = v_partner_id
    GROUP BY p.client_id, p.competence
  ),
  lines AS (
    SELECT
      d.referral_id,
      d.client_id,
      d.kind,
      d.label,
      to_char(d.competence, 'YYYY-MM') AS period,
      d.competence,
      ROUND(d.due_amount::numeric, 2) AS due_amount,
      ROUND(COALESCE(pa.paid_amount, 0)::numeric, 2) AS paid_amount,
      ROUND(GREATEST(d.due_amount - COALESCE(pa.paid_amount, 0), 0)::numeric, 2) AS pending_amount
    FROM all_due d
    LEFT JOIN paid pa
      ON (pa.client_id IS NOT DISTINCT FROM d.client_id)
     AND pa.competence = date_trunc('month', d.competence)::date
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
                  'pendingAmount', l.pending_amount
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
  )
  SELECT jsonb_build_object(
    'partner', (SELECT jsonb_build_object('id', id, 'name', name) FROM partner),
    'totals', (SELECT jsonb_build_object('due', due, 'paid', paid, 'pending', pending) FROM totals),
    'referrals', (SELECT referrals FROM referrals_json)
  )
  INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public._partner_portal_snapshot_impl(uuid, integer) FROM PUBLIC;

COMMENT ON FUNCTION public._partner_portal_snapshot_impl(uuid, integer) IS
  'comercial: núcleo do snapshot do portal — SECURITY DEFINER, só para wrappers autenticados.';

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
BEGIN
  IF NOT public.is_partner() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_partner_id := public.current_referral_partner_id();
  RETURN public._partner_portal_snapshot_impl(v_partner_id, p_months_back);
END;
$$;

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

  RETURN public._partner_portal_snapshot_impl(p_partner_id, p_months_back);
END;
$$;

REVOKE ALL ON FUNCTION public.partner_portal_snapshot(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_portal_snapshot(integer) TO authenticated;

REVOKE ALL ON FUNCTION public.partner_portal_snapshot_for_admin(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_portal_snapshot_for_admin(uuid, integer) TO authenticated;

COMMENT ON FUNCTION public.partner_portal_snapshot_for_admin(uuid, integer) IS
  'admin: prévia do portal /parceiro para um referral_partners.id — exige is_admin, sem expor MRR.';