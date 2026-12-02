-- Rodada 2 (forward-only; não edita migrations anteriores). Candidato LOCAL, não aplicado em produção.
-- WARN1: escrita de tasks no ramo de área exige vínculo na operação (como can_see_task).
-- WARN2: fallback legado do webhook (operation_financials) só para service_role/admin.
-- WARN3/4: classificador cobre chaves de custo/cobrança; regex literal constante, sem CTE/string_agg.

-- ── WARN1: tasks INSERT/UPDATE/DELETE ─────────────────────────────────────
DROP POLICY IF EXISTS tasks_scoped_insert ON public.tasks;
CREATE POLICY tasks_scoped_insert ON public.tasks FOR INSERT TO authenticated
  WITH CHECK (
    (area_id IS NULL AND public.can_see_operation(operation_id))
    OR (
      area_id IS NOT NULL
      AND (
        public.is_admin()
        OR (
          public.can_see_operation(operation_id)
          AND public.user_in_area(area_id)
          AND public.area_can_reach_operation(area_id, operation_id)
        )
      )
    )
  );

DROP POLICY IF EXISTS tasks_scoped_update ON public.tasks;
CREATE POLICY tasks_scoped_update ON public.tasks FOR UPDATE TO authenticated
  USING (
    (area_id IS NULL AND public.can_see_operation(operation_id))
    OR (
      area_id IS NOT NULL
      AND (
        public.is_admin()
        OR (
          public.can_see_operation(operation_id)
          AND public.user_in_area(area_id)
          AND public.area_can_reach_operation(area_id, operation_id)
        )
      )
    )
  )
  WITH CHECK (
    (area_id IS NULL AND public.can_see_operation(operation_id))
    OR (
      area_id IS NOT NULL
      AND (
        public.is_admin()
        OR (
          public.can_see_operation(operation_id)
          AND public.user_in_area(area_id)
          AND public.area_can_reach_operation(area_id, operation_id)
        )
      )
    )
  );

DROP POLICY IF EXISTS tasks_scoped_delete ON public.tasks;
CREATE POLICY tasks_scoped_delete ON public.tasks FOR DELETE TO authenticated
  USING (
    (area_id IS NULL AND public.can_see_operation(operation_id))
    OR (
      area_id IS NOT NULL
      AND (
        public.is_admin()
        OR (
          public.can_see_operation(operation_id)
          AND public.user_in_area(area_id)
          AND public.area_can_reach_operation(area_id, operation_id)
        )
      )
    )
  );

-- ── WARN2: webhook — fallback financeiro só service_role/admin ────────────
CREATE OR REPLACE FUNCTION public.resolve_operation_notification_webhook(p_operation_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN auth.role() = 'service_role'
      OR public.is_admin()
      OR public.can_see_operation(p_operation_id)
    THEN COALESCE(
      (
        SELECT trim(t.url)
        FROM public.client_tech_items t
        WHERE t.operation_id = p_operation_id
          AND t.category = 'n8n_webhook'
          AND t.url IS NOT NULL
          AND char_length(trim(t.url)) > 0
        ORDER BY t.sort_order, t.created_at
        LIMIT 1
      ),
      CASE WHEN auth.role() = 'service_role' OR public.is_admin() THEN (
        SELECT trim(f.notification_webhook_url)
        FROM public.operation_financials f
        WHERE f.operation_id = p_operation_id
          AND f.notification_webhook_url IS NOT NULL
          AND char_length(trim(f.notification_webhook_url)) > 0
      ) END
    )
    ELSE NULL
  END;
$$;

REVOKE EXECUTE ON FUNCTION public.resolve_operation_notification_webhook(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_operation_notification_webhook(uuid) TO authenticated, service_role;

COMMENT ON FUNCTION public.resolve_operation_notification_webhook(uuid) IS
  'notificação: URL do webhook n8n. client_tech_items da própria operação: service_role, admin ou can_see_operation. Fallback operation_financials (tabela admin-only): só service_role/admin. Demais recebem NULL.';

-- ── WARN3/4: classificador (regex literal constante, sem CTE) ─────────────
CREATE OR REPLACE FUNCTION public.is_sensitive_activity_event(
  p_field_key text,
  p_old jsonb,
  p_new jsonb,
  p_metadata jsonb
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = public
AS $$
  SELECT
    COALESCE(p_field_key ~ '^(operation_financials|recurrence|monthly_recurring_revenue|monthly_fixed_cost|tax_rate_pct|notification_webhook_url|amount|paid_amount|paid_at|discount|discount_amount|discount_input|discount_kind|commission_percent|monthly_value|charge_fields|payment_day_of_month|sensitive_contacts|cnpj|cpf|inscricao_estadual|formal_email|primary_contact_name|primary_contact_email|primary_contact_phone|focal_point_name|focal_point_email|focal_point_phone|financial_contact_name|financial_contact_email|financial_contact_phone|legal_representative_cpf|legal_representative_email|address_street|address_number|address_complement|address_district|address_city|address_state|address_zip)$', false)
    OR COALESCE(
         (COALESCE(p_old::text, '') || ' ' || COALESCE(p_new::text, '') || ' ' || COALESCE(p_metadata::text, ''))
           ~ '"(operation_financials|recurrence|monthly_recurring_revenue|monthly_fixed_cost|tax_rate_pct|notification_webhook_url|amount|paid_amount|paid_at|discount|discount_amount|discount_input|discount_kind|commission_percent|monthly_value|charge_fields|payment_day_of_month|sensitive_contacts|cnpj|cpf|inscricao_estadual|formal_email|primary_contact_name|primary_contact_email|primary_contact_phone|focal_point_name|focal_point_email|focal_point_phone|financial_contact_name|financial_contact_email|financial_contact_phone|legal_representative_cpf|legal_representative_email|address_street|address_number|address_complement|address_district|address_city|address_state|address_zip)"[[:space:]]*:',
         false
       );
$$;

COMMENT ON FUNCTION public.is_sensitive_activity_event(text, jsonb, jsonb, jsonb) IS
  'activity: true quando o evento toca campo sensível — financeiro de operação (MRR, custo, taxa, recorrência, webhook), custo/cobrança/comissão (amount, paid_amount, paid_at, discount*, commission_percent, monthly_value, charge_fields, payment_day_of_month) ou contato/documento do cliente. Casa field_key exato ou chave em qualquer nível de old/new/metadata. Avaliada na leitura pela policy activity_events_scoped_select: cobre linhas legadas e novas sem reescrever a trilha admin. REGRA: todo campo novo de valor financeiro/pessoal gravado em activity_events DEVE entrar nas duas listas desta função. Não é SECURITY DEFINER.';

-- Policy mantida semanticamente idêntica à da rodada 1 (escopo do assunto E (admin OU não sensível)).
DROP POLICY IF EXISTS activity_events_scoped_select ON public.activity_events;
CREATE POLICY activity_events_scoped_select ON public.activity_events
  FOR SELECT TO authenticated
  USING (
    public.can_read_activity_subject(subject_type, subject_id)
    AND (
      public.is_admin()
      OR NOT public.is_sensitive_activity_event(field_key, old_value, new_value, metadata)
    )
  );

NOTIFY pgrst, 'reload schema';
