-- Lote 2 (A3, A4, A5) — forward-only. Nenhuma migration histórica é editada.
-- Candidato LOCAL, não aplicado em produção.

-- ── A3: resolve_operation_notification_webhook com escopo ─────────────────
-- Antes: SECURITY DEFINER sem checagem + GRANT authenticated => qualquer logado lia a URL de qualquer operação.
-- Agora: devolve a URL só para service_role (cron/detectores), admin ou quem enxerga a operação
-- (can_see_operation = membro da operação; parceiro/sem vínculo recebem NULL).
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
      (
        SELECT trim(f.notification_webhook_url)
        FROM public.operation_financials f
        WHERE f.operation_id = p_operation_id
          AND f.notification_webhook_url IS NOT NULL
          AND char_length(trim(f.notification_webhook_url)) > 0
      )
    )
    ELSE NULL
  END;
$$;

REVOKE EXECUTE ON FUNCTION public.resolve_operation_notification_webhook(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_operation_notification_webhook(uuid) TO authenticated, service_role;

COMMENT ON FUNCTION public.resolve_operation_notification_webhook(uuid) IS
  'notificação: URL do webhook n8n (client_tech_items n8n_webhook, fallback operation_financials). Escopo: service_role, admin ou can_see_operation; demais recebem NULL.';

-- ── A4: client_tech_items respeita operation_id ───────────────────────────
-- Item com operation_id só é legível por quem enxerga AQUELA operação; item genérico (sem operation_id)
-- segue o escopo do cliente (comportamento anterior preservado).
DROP POLICY IF EXISTS client_tech_items_scoped_select ON public.client_tech_items;
CREATE POLICY client_tech_items_scoped_select ON public.client_tech_items
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (
      client_tech_items.operation_id IS NOT NULL
      AND public.can_see_operation(client_tech_items.operation_id)
    )
    OR (
      client_tech_items.operation_id IS NULL
      AND EXISTS (
        SELECT 1 FROM public.operations o
        WHERE o.client_id = client_tech_items.client_id
          AND public.can_see_operation(o.id)
      )
    )
  );

-- ── A5: tasks_scoped_select alinhado a can_see_task ───────────────────────
-- Tarefa de área exige vínculo na operação (can_see_operation) + área + concessão, como can_see_task.
-- Escrita (insert/update/delete) NÃO alterada neste lote; ver pendências no relatório.
DROP POLICY IF EXISTS tasks_scoped_select ON public.tasks;
CREATE POLICY tasks_scoped_select ON public.tasks FOR SELECT TO authenticated
  USING (
    (area_id IS NULL AND public.can_read_operation(operation_id))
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

NOTIFY pgrst, 'reload schema';
