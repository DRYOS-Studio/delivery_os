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
  'sistema: configurações globais versionadas (chave única). RLS enabled: admin SELECT + service_role ALL.';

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
REVOKE ALL ON FUNCTION public.partner_commission_rules_v2_activated() FROM anon;

CREATE OR REPLACE FUNCTION public.partner_commission_privileged_session()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(auth.role(), '') = 'service_role'
    OR pg_has_role(CURRENT_USER, 'pg_database_owner', 'MEMBER')
    OR EXISTS (
      SELECT 1
      FROM pg_database d
      WHERE d.datname = current_database()
        AND pg_get_userbyid(d.datdba) IN (SESSION_USER, CURRENT_USER)
    )
    OR (
      auth.uid() IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'admin'
      )
    );
$$;

REVOKE ALL ON FUNCTION public.partner_commission_privileged_session() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.partner_commission_privileged_session() FROM anon;
GRANT EXECUTE ON FUNCTION public.partner_commission_privileged_session() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.partner_commission_activation_authorized()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.partner_commission_privileged_session();
$$;

REVOKE ALL ON FUNCTION public.partner_commission_activation_authorized() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.partner_commission_activation_authorized() FROM anon;
GRANT EXECUTE ON FUNCTION public.partner_commission_activation_authorized() TO authenticated, service_role;

COMMENT ON FUNCTION public.partner_commission_activation_authorized() IS
  'comercial: is_admin, service_role ou dono do schema public (SQL direto) podem ativar/reconciliar comissão v2.';

DROP FUNCTION IF EXISTS public.partner_commission_release_sync_lock();
DROP FUNCTION IF EXISTS public.partner_commission_try_sync_lock();

CREATE OR REPLACE FUNCTION public.partner_commission_reference_tax_pct()
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.partner_commission_rules_v2_activated() THEN
      COALESCE(
        (
          SELECT
            CASE
              WHEN jsonb_typeof(s.value -> 'reference_tax_pct') = 'number' THEN
                (s.value -> 'reference_tax_pct')::numeric
              ELSE NULLIF(trim(s.value ->> 'reference_tax_pct'), '')::numeric
            END
          FROM public.delivery_system_settings s
          WHERE s.key = 'partner_commission_rules_v2'
        ),
        10::numeric
      )
    ELSE 6::numeric
  END;
$$;

REVOKE ALL ON FUNCTION public.partner_commission_reference_tax_pct() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.partner_commission_reference_tax_pct() FROM anon;

COMMENT ON FUNCTION public.partner_commission_reference_tax_pct() IS
  'comercial: % de referência na base da comissão de parceiro (6 antes da virada; após, lê partner_commission_rules_v2.reference_tax_pct, default 10).';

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
REVOKE ALL ON FUNCTION public._partner_commission_amount_for_cost(numeric, numeric, numeric, numeric) FROM anon;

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
REVOKE ALL ON FUNCTION public._partner_commission_pending_disbursement_amount(public.commission_disbursement_kind, numeric, numeric, numeric) FROM anon;

CREATE OR REPLACE FUNCTION public._partner_commission_effective_cost_mode(
  p_mode public.operation_cost_commission_mode,
  p_commission_percent numeric
)
RETURNS public.operation_cost_commission_mode
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    p_mode,
    CASE
      WHEN p_commission_percent IS NOT NULL THEN 'percent'::public.operation_cost_commission_mode
      ELSE NULL::public.operation_cost_commission_mode
    END
  );
$$;

REVOKE ALL ON FUNCTION public._partner_commission_effective_cost_mode(public.operation_cost_commission_mode, numeric) FROM PUBLIC;
REVOKE ALL ON FUNCTION public._partner_commission_effective_cost_mode(public.operation_cost_commission_mode, numeric) FROM anon;

DROP FUNCTION IF EXISTS public.activate_partner_commission_rules_v2(uuid[]);

CREATE OR REPLACE FUNCTION public.activate_partner_commission_rules_v2(
  p_conversions jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recalculated integer := 0;
  v_relinked_ids uuid[] := ARRAY[]::uuid[];
  v_still_unlinked_ids uuid[] := ARRAY[]::uuid[];
  v_warnings jsonb := '[]'::jsonb;
  v_bad text;
  r record;
  v_new_amount numeric;
  v_kind public.commission_disbursement_kind;
  v_mode public.operation_cost_commission_mode;
BEGIN
  IF NOT public.partner_commission_activation_authorized() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(881002233);

  IF public.partner_commission_rules_v2_activated() THEN
    RETURN jsonb_build_object(
      'activated', true,
      'pending_disbursements_recalculated', 0,
      'relinked_ids', '[]'::jsonb,
      'still_unlinked_ids', '[]'::jsonb,
      'warnings', '[]'::jsonb,
      'noop', true
    );
  END IF;

  IF p_conversions IS NULL OR jsonb_typeof(p_conversions) <> 'array' THEN
    RAISE EXCEPTION 'invalid_conversions: expected JSON array of {cost_id, amount}'
      USING ERRCODE = '22023';
  END IF;

  SELECT string_agg(err.msg, ', ')
  INTO v_bad
  FROM (
    SELECT format('cost_id=%s', elems.cost_id::text) AS msg
    FROM (
      SELECT (e.elem ->> 'cost_id')::uuid AS cost_id
      FROM jsonb_array_elements(p_conversions) AS e(elem)
    ) elems
    WHERE elems.cost_id IS NULL
      OR NOT EXISTS (
        SELECT 1
        FROM public.operation_costs oc
        WHERE oc.id = elems.cost_id
          AND oc.category = 'comissoes'::public.operation_cost_category
          AND oc.recurrence = 'mensal'::public.cost_recurrence
          AND oc.voided_at IS NULL
          AND oc.referral_partner_id IS NOT NULL
      )
    UNION ALL
    SELECT format(
      'cost_id=%s amount=%s',
      (e.elem ->> 'cost_id'),
      (e.elem ->> 'amount')
    ) AS msg
    FROM jsonb_array_elements(p_conversions) AS e(elem)
    WHERE COALESCE((e.elem ->> 'amount')::numeric, 0) <= 0
  ) err;

  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'invalid_conversion_costs: %', v_bad USING ERRCODE = '22023';
  END IF;

  UPDATE public.operation_costs oc
  SET
    commission_mode = 'fixed_monthly'::public.operation_cost_commission_mode,
    commission_percent = NULL,
    amount = conv.amount
  FROM (
    SELECT
      (e.elem ->> 'cost_id')::uuid AS cost_id,
      (e.elem ->> 'amount')::numeric AS amount
    FROM jsonb_array_elements(p_conversions) AS e(elem)
  ) conv
  WHERE oc.id = conv.cost_id;

  UPDATE public.operation_costs oc
  SET commission_mode = 'percent'::public.operation_cost_commission_mode
  WHERE oc.category = 'comissoes'::public.operation_cost_category
    AND oc.commission_percent IS NOT NULL
    AND oc.commission_mode IS NULL;

  WITH dup_candidates AS (
    SELECT
      d.id,
      d.operation_cost_id,
      date_trunc('month', cc.competence)::date AS cm,
      d.created_at AS row_created_at,
      oc.commission_mode,
      oc.commission_percent
    FROM public.client_charge_disbursements d
    JOIN public.client_charges cc ON cc.id = d.client_charge_id
    JOIN public.operation_costs oc ON oc.id = d.operation_cost_id
    WHERE d.category = 'comissao'::public.client_charge_disbursement_category
      AND d.paid_at IS NULL
      AND d.operation_cost_id IS NOT NULL
  ),
  dup_groups AS (
    SELECT
      dc.operation_cost_id,
      dc.cm,
      array_agg(dc.id ORDER BY dc.row_created_at, dc.id) AS ids
    FROM dup_candidates dc
    WHERE public._partner_commission_effective_cost_mode(
      dc.commission_mode, dc.commission_percent
    ) = 'fixed_monthly'::public.operation_cost_commission_mode
    GROUP BY dc.operation_cost_id, dc.cm
    HAVING count(*) > 1
  ),
  drop_pre AS (
    SELECT unnest(ids[2:array_length(ids, 1)]) AS id
    FROM dup_groups
  )
  DELETE FROM public.client_charge_disbursements d
  USING drop_pre x
  WHERE d.id = x.id;

  UPDATE public.client_charge_disbursements d
  SET
    charge_competence_month = sb.cm,
    commission_disbursement_kind = sb.kind
  FROM (
    SELECT
      d2.id,
      date_trunc('month', cc.competence)::date AS cm,
      CASE
        WHEN d2.operation_cost_id IS NOT NULL THEN
          CASE public._partner_commission_effective_cost_mode(
            oc.commission_mode, oc.commission_percent
          )
            WHEN 'fixed_monthly'::public.operation_cost_commission_mode
              THEN 'fixed_monthly'::public.commission_disbursement_kind
            ELSE 'percent'::public.commission_disbursement_kind
          END
        ELSE 'percent'::public.commission_disbursement_kind
      END AS kind
    FROM public.client_charge_disbursements d2
    JOIN public.client_charges cc ON cc.id = d2.client_charge_id
    LEFT JOIN public.operation_costs oc ON oc.id = d2.operation_cost_id
    WHERE d2.category = 'comissao'::public.client_charge_disbursement_category
  ) sb
  WHERE d.id = sb.id;

  WITH unlinked AS (
    SELECT
      d.id,
      d.client_charge_id,
      d.referral_partner_id,
      cc.operation_id
    FROM public.client_charge_disbursements d
    JOIN public.client_charges cc ON cc.id = d.client_charge_id
    WHERE d.category = 'comissao'::public.client_charge_disbursement_category
      AND d.operation_cost_id IS NULL
      AND d.referral_partner_id IS NOT NULL
      AND cc.operation_id IS NOT NULL
  ),
  matches AS (
    SELECT
      u.id AS disbursement_id,
      oc.id AS cost_id,
      count(*) OVER (PARTITION BY u.id) AS match_cnt
    FROM unlinked u
    JOIN public.operation_costs oc
      ON oc.operation_id = u.operation_id
      AND oc.referral_partner_id = u.referral_partner_id
      AND oc.category = 'comissoes'::public.operation_cost_category
      AND oc.recurrence = 'mensal'::public.cost_recurrence
      AND oc.voided_at IS NULL
  ),
  unique_matches AS (
    SELECT m.disbursement_id, m.cost_id
    FROM matches m
    WHERE m.match_cnt = 1
      AND NOT EXISTS (
        SELECT 1
        FROM public.client_charge_disbursements d2
        JOIN unlinked u ON u.id = m.disbursement_id
        WHERE d2.client_charge_id = u.client_charge_id
          AND d2.operation_cost_id = m.cost_id
          AND d2.category = 'comissao'::public.client_charge_disbursement_category
          AND d2.id <> m.disbursement_id
      )
  ),
  relinked AS (
    UPDATE public.client_charge_disbursements d
    SET operation_cost_id = um.cost_id
    FROM unique_matches um
    WHERE d.id = um.disbursement_id
    RETURNING d.id
  )
  SELECT COALESCE(array_agg(relinked.id), ARRAY[]::uuid[])
  INTO v_relinked_ids
  FROM relinked;

  SELECT COALESCE(array_agg(d.id), ARRAY[]::uuid[])
  INTO v_still_unlinked_ids
  FROM public.client_charge_disbursements d
  JOIN public.client_charges cc ON cc.id = d.client_charge_id
  WHERE d.category = 'comissao'::public.client_charge_disbursement_category
    AND d.operation_cost_id IS NULL
    AND d.referral_partner_id IS NOT NULL
    AND cc.operation_id IS NOT NULL;

  WITH dups AS (
    SELECT
      d.operation_cost_id,
      d.charge_competence_month,
      array_agg(d.id ORDER BY d.created_at, d.id) AS ids
    FROM public.client_charge_disbursements d
    JOIN public.operation_costs oc ON oc.id = d.operation_cost_id
    WHERE d.category = 'comissao'::public.client_charge_disbursement_category
      AND d.paid_at IS NULL
      AND d.operation_cost_id IS NOT NULL
      AND d.charge_competence_month IS NOT NULL
      AND public._partner_commission_effective_cost_mode(oc.commission_mode, oc.commission_percent)
        = 'fixed_monthly'::public.operation_cost_commission_mode
    GROUP BY d.operation_cost_id, d.charge_competence_month
    HAVING count(*) > 1
  ),
  drop_ids AS (
  SELECT unnest(ids[2:array_length(ids, 1)]) AS id
  FROM dups
  ),
  dropped AS (
    DELETE FROM public.client_charge_disbursements d
    USING drop_ids x
    WHERE d.id = x.id
    RETURNING d.id, d.operation_cost_id, d.charge_competence_month
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'type', 'duplicate_pending_fixed_merged',
        'operation_cost_id', dropped.operation_cost_id,
        'charge_competence_month', dropped.charge_competence_month,
        'removed_disbursement_id', dropped.id
      )
    ),
    '[]'::jsonb
  )
  INTO v_warnings
  FROM dropped;

  IF v_warnings IS NULL THEN
    v_warnings := '[]'::jsonb;
  END IF;

  INSERT INTO public.delivery_system_settings (key, value, updated_at)
  VALUES (
    'partner_commission_rules_v2',
    jsonb_build_object(
      'activated_at', to_jsonb(now()),
      'reference_tax_pct', 10
    ),
    now()
  );

  FOR r IN
    SELECT
      d.id,
      d.amount AS old_amount,
      oc.commission_mode,
      oc.commission_percent,
      oc.amount AS fixed_amount,
      cc.paid_amount,
      cc.charge_type,
      cc.status AS charge_status
    FROM public.client_charge_disbursements d
    JOIN public.client_charges cc ON cc.id = d.client_charge_id
    JOIN public.operation_costs oc ON oc.id = d.operation_cost_id
    WHERE d.category = 'comissao'::public.client_charge_disbursement_category
      AND d.paid_at IS NULL
  LOOP
    v_mode := public._partner_commission_effective_cost_mode(r.commission_mode, r.commission_percent);
    IF v_mode IS NULL THEN
      v_warnings := v_warnings || jsonb_build_array(
        format('skip_pending_disbursement %s: cost without auto commission mode', r.id)
      );
      CONTINUE;
    END IF;

  IF v_mode = 'fixed_monthly'::public.operation_cost_commission_mode THEN
      v_kind := 'fixed_monthly'::public.commission_disbursement_kind;
      IF r.charge_type IS DISTINCT FROM 'mensalidade'::public.client_charge_type
        OR r.charge_status IS DISTINCT FROM 'paga'::public.client_charge_status THEN
        v_warnings := v_warnings || jsonb_build_array(
          format(
            'skip_pending_fixed_disbursement %s: charge not mensalidade paga (type=%s status=%s)',
            r.id,
            r.charge_type,
            r.charge_status
          )
        );
        UPDATE public.client_charge_disbursements d
        SET commission_disbursement_kind = v_kind
        WHERE d.id = r.id
          AND d.commission_disbursement_kind IS DISTINCT FROM v_kind;
        CONTINUE;
      END IF;
      v_new_amount := ROUND(
        GREATEST(0, COALESCE(r.fixed_amount, 0))::numeric,
        2
      );
    ELSE
      v_kind := 'percent'::public.commission_disbursement_kind;
      v_new_amount := ROUND(
        public._partner_commission_pending_disbursement_amount(
          'percent'::public.commission_disbursement_kind,
          r.paid_amount,
          r.commission_percent,
          r.fixed_amount
        )::numeric,
        2
      );
    END IF;

    IF v_new_amount <= 0 THEN
      v_warnings := v_warnings || jsonb_build_array(
        format('skip_pending_disbursement %s: computed amount <= 0', r.id)
      );
      CONTINUE;
    END IF;

    IF ROUND(r.old_amount::numeric, 2) IS DISTINCT FROM v_new_amount
      OR EXISTS (
        SELECT 1
        FROM public.client_charge_disbursements d0
        WHERE d0.id = r.id
          AND d0.commission_disbursement_kind IS DISTINCT FROM v_kind
      ) THEN
      UPDATE public.client_charge_disbursements d
      SET
        amount = v_new_amount,
        commission_disbursement_kind = v_kind
      WHERE d.id = r.id;
      v_recalculated := v_recalculated + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'activated', public.partner_commission_rules_v2_activated(),
    'pending_disbursements_recalculated', v_recalculated,
    'relinked_ids', to_jsonb(v_relinked_ids),
    'still_unlinked_ids', to_jsonb(v_still_unlinked_ids),
    'warnings', v_warnings
  );
END;
$$;

REVOKE ALL ON FUNCTION public.activate_partner_commission_rules_v2(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.activate_partner_commission_rules_v2(jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.activate_partner_commission_rules_v2(jsonb) TO authenticated, service_role;

COMMENT ON FUNCTION public.activate_partner_commission_rules_v2(jsonb) IS
  'admin/service: virada atômica v2 — converte custos via JSON {cost_id,amount}, backfill, relink, recálculo de pendentes (10% ref / fixo), grava activated_at.';

CREATE OR REPLACE FUNCTION public.recalculate_pending_partner_commission_disbursements_for_cost(
  p_operation_cost_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated integer := 0;
  v_warnings jsonb := '[]'::jsonb;
  r record;
  v_new_amount numeric;
  v_kind public.commission_disbursement_kind;
  v_mode public.operation_cost_commission_mode;
BEGIN
  IF NOT public.partner_commission_privileged_session() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF NOT public.partner_commission_rules_v2_activated() THEN
    RAISE EXCEPTION 'partner_commission_rules_v2 not activated'
      USING ERRCODE = '55000';
  END IF;

  IF p_operation_cost_id IS NULL THEN
    RAISE EXCEPTION 'operation_cost_id required' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.operation_costs oc
    WHERE oc.id = p_operation_cost_id
      AND oc.category = 'comissoes'::public.operation_cost_category
      AND oc.voided_at IS NULL
  ) THEN
    RAISE EXCEPTION 'invalid commission cost %', p_operation_cost_id
      USING ERRCODE = '22023';
  END IF;

  FOR r IN
    SELECT
      d.id,
      d.amount AS old_amount,
      oc.commission_mode,
      oc.commission_percent,
      oc.amount AS fixed_amount,
      cc.paid_amount,
      cc.charge_type,
      cc.status AS charge_status
    FROM public.client_charge_disbursements d
    JOIN public.client_charges cc ON cc.id = d.client_charge_id
    JOIN public.operation_costs oc ON oc.id = d.operation_cost_id
    WHERE d.category = 'comissao'::public.client_charge_disbursement_category
      AND d.paid_at IS NULL
      AND oc.id = p_operation_cost_id
  LOOP
    v_mode := public._partner_commission_effective_cost_mode(r.commission_mode, r.commission_percent);
    IF v_mode IS NULL THEN
      v_warnings := v_warnings || jsonb_build_array(
        format('skip_pending_disbursement %s: cost without auto commission mode', r.id)
      );
      CONTINUE;
    END IF;

    IF v_mode = 'fixed_monthly'::public.operation_cost_commission_mode THEN
      v_kind := 'fixed_monthly'::public.commission_disbursement_kind;
      IF r.charge_type IS DISTINCT FROM 'mensalidade'::public.client_charge_type
        OR r.charge_status IS DISTINCT FROM 'paga'::public.client_charge_status THEN
        v_warnings := v_warnings || jsonb_build_array(
          format(
            'skip_pending_fixed_disbursement %s: charge not mensalidade paga',
            r.id
          )
        );
        UPDATE public.client_charge_disbursements d
        SET commission_disbursement_kind = v_kind
        WHERE d.id = r.id
          AND d.commission_disbursement_kind IS DISTINCT FROM v_kind;
        CONTINUE;
      END IF;
      v_new_amount := ROUND(GREATEST(0, COALESCE(r.fixed_amount, 0))::numeric, 2);
    ELSE
      v_kind := 'percent'::public.commission_disbursement_kind;
      v_new_amount := ROUND(
        public._partner_commission_pending_disbursement_amount(
          'percent'::public.commission_disbursement_kind,
          r.paid_amount,
          r.commission_percent,
          r.fixed_amount
        )::numeric,
        2
      );
    END IF;

    IF v_new_amount <= 0 THEN
      CONTINUE;
    END IF;

    IF ROUND(r.old_amount::numeric, 2) IS DISTINCT FROM v_new_amount
      OR EXISTS (
        SELECT 1
        FROM public.client_charge_disbursements d0
        WHERE d0.id = r.id
          AND d0.commission_disbursement_kind IS DISTINCT FROM v_kind
      ) THEN
      UPDATE public.client_charge_disbursements d
      SET amount = v_new_amount, commission_disbursement_kind = v_kind
      WHERE d.id = r.id;
      v_updated := v_updated + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'operation_cost_id', p_operation_cost_id,
    'pending_disbursements_recalculated', v_updated,
    'warnings', v_warnings
  );
END;
$$;

REVOKE ALL ON FUNCTION public.recalculate_pending_partner_commission_disbursements_for_cost(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.recalculate_pending_partner_commission_disbursements_for_cost(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.recalculate_pending_partner_commission_disbursements_for_cost(uuid) TO authenticated, service_role;

COMMENT ON FUNCTION public.recalculate_pending_partner_commission_disbursements_for_cost(uuid) IS
  'admin: após virada v2, recalcula repasses pendentes de um custo convertido ou alterado.';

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
