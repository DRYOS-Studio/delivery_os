-- Comissão parceiro v2: base de referência 10% após virada, comissão fixa mensal com repasse,
-- proteção de pendentes antes da ativação e recálculo na ativação.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'operation_cost_commission_mode') THEN
    CREATE TYPE public.operation_cost_commission_mode AS ENUM (
      'percent',
      'fixed_monthly'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'commission_disbursement_kind') THEN
    CREATE TYPE public.commission_disbursement_kind AS ENUM (
      'percent',
      'fixed_monthly'
    );
  END IF;
END $$;

COMMENT ON TYPE public.operation_cost_commission_mode IS
  'comissoes: percent = repasse % automático; fixed_monthly = R$ fixo na mensalidade quitada; NULL = legado sem repasse auto.';

COMMENT ON TYPE public.commission_disbursement_kind IS
  'recebimento: origem do cálculo da despesa de comissão (percentual ou fixo mensal).';

CREATE TABLE IF NOT EXISTS public.delivery_system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.delivery_system_settings IS
  'sistema: configurações globais versionadas (chave única). Sem RLS — só service role / SECURITY DEFINER.';

ALTER TABLE public.operation_costs
  ADD COLUMN IF NOT EXISTS commission_mode public.operation_cost_commission_mode;

COMMENT ON COLUMN public.operation_costs.commission_mode IS
  'comissoes: percent | fixed_monthly explícito. NULL + amount sem % = legado sem repasse automático.';

UPDATE public.operation_costs oc
SET commission_mode = 'percent'::public.operation_cost_commission_mode
WHERE oc.category = 'comissoes'::public.operation_cost_category
  AND oc.commission_percent IS NOT NULL
  AND oc.commission_mode IS NULL;

ALTER TABLE public.operation_costs
  DROP CONSTRAINT IF EXISTS check_operation_costs_value_shape;

ALTER TABLE public.operation_costs
  ADD CONSTRAINT check_operation_costs_value_shape CHECK (
    (
      category IS DISTINCT FROM 'comissoes'::public.operation_cost_category
      AND commission_percent IS NULL
      AND commission_mode IS NULL
      AND amount IS NOT NULL
      AND amount >= 0
    )
    OR (
      category = 'comissoes'::public.operation_cost_category
      AND (
        (
          commission_mode = 'percent'::public.operation_cost_commission_mode
          AND commission_percent IS NOT NULL
          AND amount IS NULL
        )
        OR (
          commission_mode = 'fixed_monthly'::public.operation_cost_commission_mode
          AND commission_percent IS NULL
          AND amount IS NOT NULL
          AND amount > 0
        )
        OR (
          commission_mode IS NULL
          AND commission_percent IS NULL
          AND amount IS NOT NULL
          AND amount >= 0
        )
        OR (
          commission_mode IS NULL
          AND commission_percent IS NOT NULL
          AND amount IS NULL
        )
      )
    )
  );

ALTER TABLE public.client_charge_disbursements
  ADD COLUMN IF NOT EXISTS charge_competence_month date;

ALTER TABLE public.client_charge_disbursements
  ADD COLUMN IF NOT EXISTS commission_disbursement_kind public.commission_disbursement_kind;

COMMENT ON COLUMN public.client_charge_disbursements.charge_competence_month IS
  'recebimento: 1º dia do mês de competência da cobrança que originou o repasse (fixo: unicidade por custo+mês).';

COMMENT ON COLUMN public.client_charge_disbursements.commission_disbursement_kind IS
  'recebimento: percent ou fixed_monthly quando gerado automaticamente a partir do custo.';

CREATE UNIQUE INDEX IF NOT EXISTS uq_ccd_fixed_commission_cost_competence
  ON public.client_charge_disbursements (operation_cost_id, charge_competence_month)
  WHERE category = 'comissao'::public.client_charge_disbursement_category
    AND operation_cost_id IS NOT NULL
    AND charge_competence_month IS NOT NULL
    AND commission_disbursement_kind = 'fixed_monthly'::public.commission_disbursement_kind;

CREATE OR REPLACE FUNCTION public.partner_commission_rules_v2_activated()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT (s.value ? 'activated_at')
        AND NULLIF(trim(s.value ->> 'activated_at'), '') IS NOT NULL
      FROM public.delivery_system_settings s
      WHERE s.key = 'partner_commission_rules_v2'
    ),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.partner_commission_rules_v2_activated() FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.partner_commission_reference_tax_pct()
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.partner_commission_rules_v2_activated() THEN 10::numeric
    ELSE 6::numeric
  END;
$$;

REVOKE ALL ON FUNCTION public.partner_commission_reference_tax_pct() FROM PUBLIC;

COMMENT ON FUNCTION public.partner_commission_reference_tax_pct() IS
  'comercial: % de referência na base da comissão de parceiro (6 antes da virada, 10 depois). Imposto real da operação não entra.';

DROP FUNCTION IF EXISTS public._partner_commission_amount_for_cost(numeric, numeric, numeric, numeric);

CREATE OR REPLACE FUNCTION public._partner_commission_amount_for_cost(
  p_commission_percent numeric,
  p_amount numeric,
  p_mrr numeric,
  p_tax_rate_pct numeric
)
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_commission_percent IS NOT NULL AND p_commission_percent > 0 THEN
      GREATEST(
        0,
        (
          GREATEST(0, COALESCE(p_mrr, 0))
            * (
              1.0
              - public.partner_commission_reference_tax_pct() / 100.0
            )
        ) * p_commission_percent / 100.0
      )
    ELSE COALESCE(p_amount, 0)
  END;
$$;

REVOKE ALL ON FUNCTION public._partner_commission_amount_for_cost(numeric, numeric, numeric, numeric) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public._partner_commission_pending_disbursement_amount(
  p_kind public.commission_disbursement_kind,
  p_paid_amount numeric,
  p_commission_percent numeric,
  p_fixed_amount numeric
)
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_kind = 'fixed_monthly'::public.commission_disbursement_kind THEN
      GREATEST(0, COALESCE(p_fixed_amount, 0))
    ELSE
      GREATEST(
        0,
        GREATEST(0, COALESCE(p_paid_amount, 0))
          * (1.0 - public.partner_commission_reference_tax_pct() / 100.0)
          * COALESCE(p_commission_percent, 0) / 100.0
      )
  END;
$$;

REVOKE ALL ON FUNCTION public._partner_commission_pending_disbursement_amount(public.commission_disbursement_kind, numeric, numeric, numeric) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.activate_partner_commission_rules_v2(
  p_convert_to_fixed_cost_ids uuid[] DEFAULT ARRAY[]::uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated_disbursements integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  UPDATE public.operation_costs oc
  SET
    commission_mode = 'fixed_monthly'::public.operation_cost_commission_mode,
    commission_percent = NULL
  WHERE oc.id = ANY (p_convert_to_fixed_cost_ids)
    AND oc.category = 'comissoes'::public.operation_cost_category
    AND oc.commission_mode IS DISTINCT FROM 'fixed_monthly'::public.operation_cost_commission_mode;

  UPDATE public.operation_costs oc
  SET commission_mode = 'percent'::public.operation_cost_commission_mode
  WHERE oc.category = 'comissoes'::public.operation_cost_category
    AND oc.commission_percent IS NOT NULL
    AND oc.commission_mode IS NULL;

  INSERT INTO public.delivery_system_settings (key, value, updated_at)
  VALUES (
    'partner_commission_rules_v2',
    jsonb_build_object('activated_at', to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')),
    now()
  )
  ON CONFLICT (key) DO UPDATE
  SET
    value = CASE
      WHEN public.delivery_system_settings.value ? 'activated_at' THEN public.delivery_system_settings.value
      ELSE excluded.value
    END,
    updated_at = now();

  WITH pending AS (
    SELECT
      d.id,
      public._partner_commission_pending_disbursement_amount(
        d.commission_disbursement_kind,
        cc.paid_amount,
        oc.commission_percent,
        oc.amount
      ) AS new_amount
    FROM public.client_charge_disbursements d
    JOIN public.client_charges cc ON cc.id = d.client_charge_id
    LEFT JOIN public.operation_costs oc ON oc.id = d.operation_cost_id
    WHERE d.category = 'comissao'::public.client_charge_disbursement_category
      AND d.paid_at IS NULL
      AND d.operation_cost_id IS NOT NULL
      AND d.commission_disbursement_kind IS NOT NULL
  )
  UPDATE public.client_charge_disbursements d
  SET amount = ROUND(pending.new_amount::numeric, 2)
  FROM pending
  WHERE d.id = pending.id
    AND pending.new_amount > 0
    AND ROUND(d.amount::numeric, 2) IS DISTINCT FROM ROUND(pending.new_amount::numeric, 2);

  GET DIAGNOSTICS v_updated_disbursements = ROW_COUNT;

  RETURN jsonb_build_object(
    'activated', public.partner_commission_rules_v2_activated(),
    'pending_disbursements_recalculated', v_updated_disbursements
  );
END;
$$;

REVOKE ALL ON FUNCTION public.activate_partner_commission_rules_v2(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.activate_partner_commission_rules_v2(uuid[]) TO authenticated;

COMMENT ON FUNCTION public.activate_partner_commission_rules_v2(uuid[]) IS
  'admin: virada atômica — converte custos para fixo, recalcula repasses automáticos pendentes com regra nova (10% / fixo integral), grava activated_at.';

ALTER TABLE public.delivery_system_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS delivery_system_settings_admin_select ON public.delivery_system_settings;
CREATE POLICY delivery_system_settings_admin_select ON public.delivery_system_settings
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS delivery_system_settings_service ON public.delivery_system_settings;
CREATE POLICY delivery_system_settings_service ON public.delivery_system_settings
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);


NOTIFY pgrst, 'reload schema';
