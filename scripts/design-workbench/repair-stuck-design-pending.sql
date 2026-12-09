-- Reparo manual (Rafael): tarefas Design com versão atual, status doing/todo/blocked,
-- revisão MCP "pending" (versão sem evento submitted na versão atual).
-- Não executar automaticamente em produção.
\set ON_ERROR_STOP on

BEGIN;

DO $$
DECLARE r record; v_submitted boolean;
BEGIN
  FOR r IN
    SELECT t.id AS task_id, v.id AS version_id, v.created_by
    FROM public.tasks t
    JOIN public.task_delivery_versions v ON v.task_id=t.id AND v.is_current
    WHERE t.task_kind='design'
      AND t.status IN ('todo','doing','blocked')
      AND v.file_id IS NULL
      AND (v.delivery_url IS NOT NULL OR v.delivery_description IS NOT NULL)
  LOOP
    SELECT EXISTS (
      SELECT 1 FROM public.task_review_events e
      WHERE e.task_id=r.task_id AND e.version_id=r.version_id AND e.action='submitted'
    ) INTO v_submitted;
    IF NOT v_submitted THEN
      UPDATE public.tasks
        SET design_approved_version_id=NULL, design_approved_by=NULL, design_approved_at=NULL,
            status='review'::public.task_status
        WHERE id=r.task_id;
      INSERT INTO public.task_review_events(task_id,version_id,action,actor_profile_id)
        VALUES (r.task_id,r.version_id,'submitted',r.created_by);
      RAISE NOTICE 'repaired task % version %', r.task_id, r.version_id;
    END IF;
  END LOOP;
END $$;

COMMIT;