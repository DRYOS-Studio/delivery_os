-- integration: corrige actor snapshot (profiles.name) e loga falhas de enqueue nos triggers.

CREATE TABLE IF NOT EXISTS public.task_webhook_enqueue_errors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  context text NOT NULL,
  task_id uuid,
  comment_id uuid,
  sqlstate text,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_task_webhook_enqueue_errors_context_len
    CHECK (char_length(btrim(context)) BETWEEN 2 AND 80),
  CONSTRAINT chk_task_webhook_enqueue_errors_message_len
    CHECK (char_length(btrim(message)) >= 1 AND char_length(message) <= 2000),
  CONSTRAINT fk_task_webhook_enqueue_errors_task
    FOREIGN KEY (task_id) REFERENCES public.tasks (id) ON DELETE SET NULL,
  CONSTRAINT fk_task_webhook_enqueue_errors_comment
    FOREIGN KEY (comment_id) REFERENCES public.task_comments (id) ON DELETE SET NULL
);

COMMENT ON TABLE public.task_webhook_enqueue_errors IS
  'integration: falhas ao enfileirar webhook de tarefa nos triggers. Admin-only na UI; escrita só via task_webhook_log_enqueue_error.';

CREATE INDEX IF NOT EXISTS idx_task_webhook_enqueue_errors_created
  ON public.task_webhook_enqueue_errors (created_at DESC);

CREATE OR REPLACE FUNCTION public.task_webhook_log_enqueue_error(
  p_context text,
  p_task_id uuid,
  p_comment_id uuid,
  p_sqlstate text,
  p_message text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  BEGIN
    INSERT INTO public.task_webhook_enqueue_errors (
      context,
      task_id,
      comment_id,
      sqlstate,
      message
    )
    VALUES (
      left(btrim(coalesce(p_context, 'unknown')), 80),
      p_task_id,
      p_comment_id,
      nullif(left(btrim(coalesce(p_sqlstate, '')), 10), ''),
      left(coalesce(p_message, 'unknown error'), 2000)
    );
  EXCEPTION
    WHEN OTHERS THEN
      RAISE WARNING 'task_webhook_log_enqueue_error failed: %', SQLERRM;
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.task_webhook_log_enqueue_error(text, uuid, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.task_webhook_log_enqueue_error(text, uuid, uuid, text, text) FROM anon, authenticated;

COMMENT ON FUNCTION public.task_webhook_log_enqueue_error(text, uuid, uuid, text, text) IS
  'integration: persiste erro de enqueue sem abortar a transação da tarefa. Chamado pelos triggers.';

CREATE OR REPLACE FUNCTION public.task_webhook_actor_snapshot()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_display text;
BEGIN
  IF v_uid IS NOT NULL THEN
    SELECT p.name INTO v_display FROM public.profiles p WHERE p.id = v_uid;
    RETURN jsonb_build_object(
      'kind', 'profile',
      'profile_id', v_uid,
      'display_name', coalesce(nullif(btrim(v_display), ''), 'Membro')
    );
  END IF;
  RETURN jsonb_build_object('kind', 'system');
END;
$$;

REVOKE ALL ON FUNCTION public.task_webhook_actor_snapshot() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.task_webhook_actor_snapshot() FROM anon, authenticated;

COMMENT ON FUNCTION public.task_webhook_actor_snapshot() IS
  'integration: actor de webhook a partir de auth.uid() na transação da mutação (profiles.name).';

CREATE OR REPLACE FUNCTION public.trg_task_webhook_outbox_tasks()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    BEGIN
      PERFORM public.task_webhook_enqueue_for_task(
        NEW.id, 'task.created', NULL, NEW.status, '{}'::jsonb
      );
      IF public.task_status_is_done(NEW.status) THEN
        PERFORM public.task_webhook_enqueue_for_task(
          NEW.id, 'task.completed', NULL, NEW.status, '{}'::jsonb
        );
      END IF;
    EXCEPTION
      WHEN OTHERS THEN
        PERFORM public.task_webhook_log_enqueue_error(
          'tasks_insert', NEW.id, NULL, SQLSTATE, SQLERRM
        );
        RAISE WARNING 'task_webhook_enqueue tasks INSERT %: %', NEW.id, SQLERRM;
    END;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      BEGIN
        PERFORM public.task_webhook_enqueue_for_task(
          NEW.id,
          'task.status_changed',
          OLD.status,
          NEW.status,
          jsonb_build_object('new_status', NEW.status)
        );
        IF public.task_status_is_done(NEW.status)
           AND NOT public.task_status_is_done(OLD.status) THEN
          PERFORM public.task_webhook_enqueue_for_task(
            NEW.id, 'task.completed', OLD.status, NEW.status, '{}'::jsonb
          );
        END IF;
      EXCEPTION
        WHEN OTHERS THEN
          PERFORM public.task_webhook_log_enqueue_error(
            'tasks_update_status', NEW.id, NULL, SQLSTATE, SQLERRM
          );
          RAISE WARNING 'task_webhook_enqueue tasks UPDATE %: %', NEW.id, SQLERRM;
      END;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_task_webhook_outbox_comments()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    BEGIN
      SELECT t.status INTO v_status FROM public.tasks t WHERE t.id = NEW.task_id;
      PERFORM public.task_webhook_enqueue_for_task(
        NEW.task_id,
        'task.comment_added',
        NULL,
        v_status,
        jsonb_build_object('comment_id', NEW.id),
        NEW.id
      );
    EXCEPTION
      WHEN OTHERS THEN
        PERFORM public.task_webhook_log_enqueue_error(
          'comment_insert', NEW.task_id, NEW.id, SQLSTATE, SQLERRM
        );
        RAISE WARNING 'task_webhook_enqueue comment %: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$$;

ALTER TABLE public.task_webhook_enqueue_errors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS task_webhook_enqueue_errors_admin_select ON public.task_webhook_enqueue_errors;
CREATE POLICY task_webhook_enqueue_errors_admin_select ON public.task_webhook_enqueue_errors
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS task_webhook_enqueue_errors_service ON public.task_webhook_enqueue_errors;
CREATE POLICY task_webhook_enqueue_errors_service ON public.task_webhook_enqueue_errors
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON TABLE public.task_webhook_enqueue_errors FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.task_webhook_enqueue_errors TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.task_webhook_enqueue_errors TO service_role;

NOTIFY pgrst, 'reload schema';