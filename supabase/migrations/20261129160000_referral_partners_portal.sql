-- Portal de parceiros externos (leitura): indicações, comissões e pagamentos.
-- Reaproveita operation_costs (comissoes + referral_partner_id) e client_acquisition_costs (comissao_indicacao).
-- Pré-requisito: 20261129155900_add_partner_role.sql (enum user_role + partner).

-- ── Catálogo de parceiros (indicadores externos) ───────────────────────────

CREATE TABLE IF NOT EXISTS public.referral_partners (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  email       text,
  notes       text,
  profile_id  uuid,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  CONSTRAINT fk_referral_partners_profile
    FOREIGN KEY (profile_id) REFERENCES public.profiles (id) ON DELETE SET NULL,
  CONSTRAINT chk_referral_partners_name_len
    CHECK (char_length(trim(name)) >= 2 AND char_length(name) <= 200),
  CONSTRAINT chk_referral_partners_email_shape
    CHECK (email IS NULL OR (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND char_length(email) <= 320))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_referral_partners_profile_id
  ON public.referral_partners (profile_id)
  WHERE profile_id IS NOT NULL AND archived_at IS NULL;

COMMENT ON TABLE public.referral_partners IS
  'comercial: parceiro externo indicador — login opcional via profiles.role=partner + profile_id.';

DROP TRIGGER IF EXISTS set_referral_partners_updated_at ON public.referral_partners;
CREATE TRIGGER set_referral_partners_updated_at
  BEFORE UPDATE ON public.referral_partners
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── Indicação: parceiro × cliente ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.partner_referrals (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id   uuid NOT NULL,
  client_id    uuid NOT NULL,
  operation_id uuid,
  notes        text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  created_by   uuid,
  CONSTRAINT fk_partner_referrals_partner
    FOREIGN KEY (partner_id) REFERENCES public.referral_partners (id) ON DELETE CASCADE,
  CONSTRAINT fk_partner_referrals_client
    FOREIGN KEY (client_id) REFERENCES public.clients (id) ON DELETE CASCADE,
  CONSTRAINT fk_partner_referrals_operation
    FOREIGN KEY (operation_id) REFERENCES public.operations (id) ON DELETE SET NULL,
  CONSTRAINT fk_partner_referrals_created_by
    FOREIGN KEY (created_by) REFERENCES public.profiles (id) ON DELETE SET NULL,
  CONSTRAINT uq_partner_referrals_partner_client UNIQUE (partner_id, client_id)
);

CREATE INDEX IF NOT EXISTS idx_partner_referrals_partner
  ON public.partner_referrals (partner_id);

COMMENT ON TABLE public.partner_referrals IS
  'comercial: cliente indicado por parceiro — operation_id ancora comissão recorrente (custos da operação).';

-- ── Pagamentos ao parceiro (contas a pagar simplificado) ────────────────────

CREATE TABLE IF NOT EXISTS public.partner_commission_payouts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL,
  client_id  uuid,
  competence date NOT NULL,
  amount     numeric(14, 2) NOT NULL,
  paid_on    date NOT NULL,
  notes      text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  CONSTRAINT fk_partner_payouts_partner
    FOREIGN KEY (partner_id) REFERENCES public.referral_partners (id) ON DELETE CASCADE,
  CONSTRAINT fk_partner_payouts_client
    FOREIGN KEY (client_id) REFERENCES public.clients (id) ON DELETE SET NULL,
  CONSTRAINT fk_partner_payouts_created_by
    FOREIGN KEY (created_by) REFERENCES public.profiles (id) ON DELETE SET NULL,
  CONSTRAINT chk_partner_payouts_amount_positive CHECK (amount > 0)
);

CREATE INDEX IF NOT EXISTS idx_partner_payouts_partner_competence
  ON public.partner_commission_payouts (partner_id, competence DESC);

COMMENT ON TABLE public.partner_commission_payouts IS
  'comercial: pagamento registrado ao parceiro — parceiro vê só as próprias linhas via RLS.';

-- ── Atribuição de comissão em custos existentes ─────────────────────────────

ALTER TABLE public.operation_costs
  ADD COLUMN IF NOT EXISTS referral_partner_id uuid;

ALTER TABLE public.operation_costs
  DROP CONSTRAINT IF EXISTS fk_operation_costs_referral_partner;
ALTER TABLE public.operation_costs
  ADD CONSTRAINT fk_operation_costs_referral_partner
  FOREIGN KEY (referral_partner_id) REFERENCES public.referral_partners (id) ON DELETE SET NULL;

COMMENT ON COLUMN public.operation_costs.referral_partner_id IS
  'comercial: parceiro que recebe esta comissão (categoria comissoes).';

ALTER TABLE public.client_acquisition_costs
  ADD COLUMN IF NOT EXISTS referral_partner_id uuid;

ALTER TABLE public.client_acquisition_costs
  DROP CONSTRAINT IF EXISTS fk_client_acquisition_costs_referral_partner;
ALTER TABLE public.client_acquisition_costs
  ADD CONSTRAINT fk_client_acquisition_costs_referral_partner
  FOREIGN KEY (referral_partner_id) REFERENCES public.referral_partners (id) ON DELETE SET NULL;

COMMENT ON COLUMN public.client_acquisition_costs.referral_partner_id IS
  'comercial: parceiro da indicação quando category=comissao_indicacao.';

-- ── Helpers de papel ───────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.is_partner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'partner'::public.user_role
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_partner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_partner() TO authenticated;

CREATE OR REPLACE FUNCTION public.current_referral_partner_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT rp.id
  FROM public.referral_partners rp
  WHERE rp.profile_id = auth.uid()
    AND rp.archived_at IS NULL
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.current_referral_partner_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_referral_partner_id() TO authenticated;

COMMENT ON FUNCTION public.is_partner() IS
  'auth: true se profiles.role=partner. STABLE SECURITY DEFINER.';
COMMENT ON FUNCTION public.current_referral_partner_id() IS
  'comercial: id do parceiro vinculado ao login atual (referral_partners.profile_id).';

-- Parceiro não herda visibilidade de operação
CREATE OR REPLACE FUNCTION public.can_see_operation(op_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    NOT public.is_partner()
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.operation_members
        WHERE profile_id = auth.uid() AND operation_id = op_id
      )
    );
$$;

-- ── Cálculo interno de comissão mensal (não expõe MRR) ─────────────────────

CREATE OR REPLACE FUNCTION public._partner_commission_amount_for_cost(
  p_commission_percent numeric,
  p_amount numeric,
  p_mrr numeric,
  p_tax_rate_pct numeric
)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_commission_percent IS NOT NULL AND p_commission_percent > 0 THEN
      GREATEST(
        0,
        (
          GREATEST(
            0,
            COALESCE(p_mrr, 0)
              - CASE
                  WHEN COALESCE(p_tax_rate_pct, 0) > 0 AND COALESCE(p_mrr, 0) > 0
                  THEN COALESCE(p_mrr, 0) * p_tax_rate_pct / 100.0
                  ELSE 0
                END
          )
        ) * p_commission_percent / 100.0
      )
    ELSE COALESCE(p_amount, 0)
  END;
$$;

REVOKE ALL ON FUNCTION public._partner_commission_amount_for_cost(numeric, numeric, numeric, numeric) FROM PUBLIC;

-- ── RPC: snapshot do portal (somente campos permitidos) ────────────────────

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

REVOKE ALL ON FUNCTION public.partner_portal_snapshot(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_portal_snapshot(integer) TO authenticated;

COMMENT ON FUNCTION public.partner_portal_snapshot(integer) IS
  'portal parceiro: indicações, comissões por período e pagamentos — sem dados internos (MRR/custos).';

-- ── RLS ───────────────────────────────────────────────────────────────────

ALTER TABLE public.referral_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_commission_payouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS referral_partners_admin_all ON public.referral_partners;
CREATE POLICY referral_partners_admin_all ON public.referral_partners
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS referral_partners_self_select ON public.referral_partners;
CREATE POLICY referral_partners_self_select ON public.referral_partners
  FOR SELECT TO authenticated
  USING (id = public.current_referral_partner_id());

DROP POLICY IF EXISTS partner_referrals_admin_all ON public.partner_referrals;
CREATE POLICY partner_referrals_admin_all ON public.partner_referrals
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS partner_referrals_self_select ON public.partner_referrals;
CREATE POLICY partner_referrals_self_select ON public.partner_referrals
  FOR SELECT TO authenticated
  USING (partner_id = public.current_referral_partner_id());

DROP POLICY IF EXISTS partner_payouts_admin_all ON public.partner_commission_payouts;
CREATE POLICY partner_payouts_admin_all ON public.partner_commission_payouts
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS partner_payouts_self_select ON public.partner_commission_payouts;
CREATE POLICY partner_payouts_self_select ON public.partner_commission_payouts
  FOR SELECT TO authenticated
  USING (partner_id = public.current_referral_partner_id());

-- Partner não usa MCP: revogar leitura ampla não necessária — tabelas internas já bloqueiam.

NOTIFY pgrst, 'reload schema';