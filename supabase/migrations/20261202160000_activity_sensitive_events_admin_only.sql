-- security-fix-activity-rls (Lote 1, A1+A2)
-- Eventos de activity_events que carregam dado financeiro ou de contato
-- sensível passam a ser legíveis só por admin. A decisão é tomada na LEITURA
-- (policy), não na escrita: cobre linhas legadas e novas sem reescrever a
-- trilha admin. Forward-only; nenhuma migration existente é editada e
-- activity_events não sofre UPDATE/DELETE aqui.

-- 1. Classificador de evento sensível ------------------------------------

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
  WITH sensitive(key) AS (
    VALUES
      -- financeiras
      ('operation_financials'),
      ('recurrence'),
      ('monthly_recurring_revenue'),
      ('monthly_fixed_cost'),
      ('tax_rate_pct'),
      ('notification_webhook_url'),
      -- contatos
      ('sensitive_contacts'),
      ('cnpj'),
      ('cpf'),
      ('inscricao_estadual'),
      ('formal_email'),
      ('primary_contact_name'),
      ('primary_contact_email'),
      ('primary_contact_phone'),
      ('focal_point_name'),
      ('focal_point_email'),
      ('focal_point_phone'),
      ('financial_contact_name'),
      ('financial_contact_email'),
      ('financial_contact_phone'),
      ('legal_representative_cpf'),
      ('legal_representative_email'),
      ('address_street'),
      ('address_number'),
      ('address_complement'),
      ('address_district'),
      ('address_city'),
      ('address_state'),
      ('address_zip')
  )
  -- Chaves em QUALQUER nível (inclui objetos/arrays aninhados) via texto canônico do jsonb
  -- ("chave": valor). Falso positivo só superprotege (esconde de membro); nunca vaza.
  SELECT
    COALESCE(p_field_key IN (SELECT key FROM sensitive), false)
    OR COALESCE(
         (COALESCE(p_old::text, '') || ' ' || COALESCE(p_new::text, '') || ' ' || COALESCE(p_metadata::text, ''))
           ~ ('"(' || (SELECT string_agg(key, '|') FROM sensitive) || ')"[[:space:]]*:'),
         false
       );
$$;

REVOKE ALL ON FUNCTION public.is_sensitive_activity_event(text, jsonb, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_sensitive_activity_event(text, jsonb, jsonb, jsonb) TO authenticated;

COMMENT ON FUNCTION public.is_sensitive_activity_event(text, jsonb, jsonb, jsonb) IS
  'activity: true quando o evento toca campo financeiro/contato sensível (field_key ou chave de topo de old/new/metadata). Avaliada na leitura pela policy activity_events_scoped_select, então cobre linhas legadas e novas sem reescrever a trilha admin. Não é SECURITY DEFINER.';

-- 2. Policy de leitura ---------------------------------------------------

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
