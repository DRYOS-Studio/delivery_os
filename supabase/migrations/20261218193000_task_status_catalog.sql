-- Catálogo configurável de status de tarefa (substitui enum task_status fixo).
-- Seeds: 5 status legados + waiting_client ("Aguardando cliente").

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'task_status_semantic') THEN
    CREATE TYPE public.task_status_semantic AS ENUM (
      'open',
      'in_progress',
      'waiting',
      'review',
      'done'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.task_status_catalog (
  key               text PRIMARY KEY,
  label             text NOT NULL,
  pill_variant      text NOT NULL DEFAULT 'neutral',
  sort_order        integer NOT NULL,
  semantic_category public.task_status_semantic NOT NULL,
  is_system         boolean NOT NULL DEFAULT false,
  is_active         boolean NOT NULL DEFAULT true,
  archived_at       timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_task_status_catalog_key
    CHECK (key ~ '^[a-z][a-z0-9_]{0,62}$'),
  CONSTRAINT chk_task_status_catalog_pill
    CHECK (pill_variant IN ('neutral', 'oak', 'sage', 'ok', 'warning', 'critical')),
  CONSTRAINT chk_task_status_catalog_label_len
    CHECK (char_length(btrim(label)) BETWEEN 2 AND 80)
);

COMMENT ON TABLE public.task_status_catalog IS
  'tarefas: catálogo admin de status (slug estável + rótulo PT + categoria semântica p/ abertas/concluídas e fluxo Design). FK em tasks.status; desativar não apaga linha — tarefas antigas mantêm referência.';
COMMENT ON COLUMN public.task_status_catalog.key IS
  'Slug estável (snake_case). Seeds casam o enum antigo: todo/doing/blocked/review/done/waiting_client.';
COMMENT ON COLUMN public.task_status_catalog.semantic_category IS
  'done = concluída (completed_at); open/in_progress/waiting/review = aberta para métricas e filtros.';

INSERT INTO public.task_status_catalog (key, label, pill_variant, sort_order, semantic_category, is_system)
VALUES
  ('todo', 'A fazer', 'neutral', 10, 'open', true),
  ('doing', 'Em andamento', 'oak', 20, 'in_progress', true),
  ('waiting_client', 'Aguardando cliente', 'warning', 30, 'waiting', true),
  ('blocked', 'Bloqueada', 'critical', 40, 'waiting', true),
  ('review', 'Em revisão', 'sage', 50, 'review', true),
  ('done', 'Concluída', 'ok', 60, 'done', true)
ON CONFLICT (key) DO NOTHING;

-- Enum → text + FK (idempotente se já aplicado).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'tasks'
      AND column_name = 'status' AND udt_name = 'task_status'
  ) THEN
    ALTER TABLE public.tasks ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE public.tasks
      ALTER COLUMN status TYPE text USING status::text;
    ALTER TABLE public.tasks ALTER COLUMN status SET DEFAULT 'todo';
  END IF;
END $$;

ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS fk_tasks_status;
ALTER TABLE public.tasks
  ADD CONSTRAINT fk_tasks_status
  FOREIGN KEY (status) REFERENCES public.task_status_catalog (key);

CREATE OR REPLACE FUNCTION public.task_status_is_done(p_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT semantic_category = 'done'::public.task_status_semantic
     FROM public.task_status_catalog WHERE key = p_key),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.task_status_is_open(p_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT semantic_category <> 'done'::public.task_status_semantic
     FROM public.task_status_catalog WHERE key = p_key),
    true
  );
$$;

CREATE OR REPLACE FUNCTION public.enforce_task_status_catalog_active()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_row public.task_status_catalog%ROWTYPE;
BEGIN
  IF TG_OP = 'INSERT' OR (NEW.status IS DISTINCT FROM OLD.status) THEN
    SELECT * INTO v_row FROM public.task_status_catalog WHERE key = NEW.status;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'Status de tarefa desconhecido.';
    END IF;
    IF NOT v_row.is_active THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Este status está desativado. Escolha outro ou reative-o no painel admin.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_task_status_catalog_active ON public.tasks;
CREATE TRIGGER enforce_task_status_catalog_active
  BEFORE INSERT OR UPDATE OF status ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_task_status_catalog_active();

CREATE OR REPLACE FUNCTION public.manage_task_completed_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND public.task_status_is_done(NEW.status)) THEN
    NEW.completed_at := COALESCE(NEW.completed_at, now());
  ELSIF (TG_OP = 'UPDATE') THEN
    IF public.task_status_is_done(NEW.status)
       AND NOT public.task_status_is_done(OLD.status) THEN
      NEW.completed_at := now();
    ELSIF NOT public.task_status_is_done(NEW.status)
          AND public.task_status_is_done(OLD.status) THEN
      NEW.completed_at := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Design RPCs: sem cast para enum removido.
CREATE OR REPLACE FUNCTION public.create_design_delivery_version(p_task_id uuid, p_file_id uuid, p_note text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_task public.tasks%ROWTYPE; v_id uuid; v_no integer;
BEGIN
  SELECT * INTO v_task FROM public.tasks WHERE id = p_task_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR NOT public.can_write_task(p_task_id)
     OR NOT public.design_profile_can_access(auth.uid(), v_task.operation_id, v_task.area_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Sem permissão para enviar entrega nesta tarefa.';
  END IF;
  IF v_task.task_kind IS DISTINCT FROM 'design' THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Entregas versionadas existem só em tarefa de design.';
  END IF;
  SELECT coalesce(max(version_no), 0) + 1 INTO v_no FROM public.task_delivery_versions WHERE task_id = p_task_id;
  UPDATE public.task_delivery_versions SET is_current = false WHERE task_id = p_task_id AND is_current;
  INSERT INTO public.task_delivery_versions (task_id, version_no, file_id, note, created_by)
    VALUES (p_task_id, v_no, p_file_id, nullif(trim(p_note), ''), auth.uid()) RETURNING id INTO v_id;
  UPDATE public.tasks SET design_approved_version_id = NULL, design_approved_by = NULL, design_approved_at = NULL,
    status = CASE WHEN status IN ('review', 'done') THEN 'doing' ELSE status END
  WHERE id = p_task_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.register_design_delivery_version(
  p_task_id uuid, p_delivery_url text DEFAULT NULL,
  p_delivery_description text DEFAULT NULL, p_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_task public.tasks%ROWTYPE; v_id uuid; v_no integer;
BEGIN
  SELECT * INTO v_task FROM public.tasks WHERE id = p_task_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR NOT public.can_write_task(p_task_id)
     OR NOT public.design_profile_can_access(auth.uid(), v_task.operation_id, v_task.area_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Sem permissão para enviar entrega nesta tarefa.';
  END IF;
  IF v_task.task_kind IS DISTINCT FROM 'design' THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Entregas versionadas existem só em tarefa de design.';
  END IF;
  IF (p_delivery_url IS NULL AND p_delivery_description IS NULL)
     OR (p_delivery_url IS NOT NULL AND (p_delivery_url !~* '^https?://[^[:space:]<>"]+$' OR char_length(p_delivery_url) > 2000))
     OR (p_delivery_description IS NOT NULL AND char_length(btrim(p_delivery_description, E' \t\r\n')) NOT BETWEEN 1 AND 5000) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Entrega inválida: informe link http/https sem espaços (até 2000 caracteres) ou descrição não vazia (até 5000 caracteres).';
  END IF;
  IF p_note IS NOT NULL AND char_length(p_note) > 2000 THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Nota da versão muito longa.';
  END IF;
  SELECT coalesce(max(version_no), 0) + 1 INTO v_no FROM public.task_delivery_versions WHERE task_id = p_task_id;
  UPDATE public.task_delivery_versions SET is_current = false WHERE task_id = p_task_id AND is_current;
  INSERT INTO public.task_delivery_versions (task_id, version_no, delivery_url, delivery_description, note, created_by)
    VALUES (p_task_id, v_no, p_delivery_url, p_delivery_description, nullif(trim(p_note), ''), auth.uid()) RETURNING id INTO v_id;
  UPDATE public.tasks SET design_approved_version_id = NULL, design_approved_by = NULL, design_approved_at = NULL,
    status = CASE WHEN status IN ('review', 'done') THEN 'doing' ELSE status END WHERE id = p_task_id;
  UPDATE public.tasks SET status = 'review' WHERE id = p_task_id;
  INSERT INTO public.task_review_events (task_id, version_id, action, actor_profile_id)
    VALUES (p_task_id, v_id, 'version_added', auth.uid());
  INSERT INTO public.task_review_events (task_id, version_id, action, actor_profile_id)
    VALUES (p_task_id, v_id, 'submitted', auth.uid());
  RETURN v_id;
END;
$$;

DROP TYPE IF EXISTS public.task_status;

ALTER TABLE public.task_status_catalog ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS task_status_catalog_admin_all ON public.task_status_catalog;
CREATE POLICY task_status_catalog_admin_all ON public.task_status_catalog
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS task_status_catalog_authenticated_select ON public.task_status_catalog;
CREATE POLICY task_status_catalog_authenticated_select ON public.task_status_catalog
  FOR SELECT TO authenticated
  USING (true);

NOTIFY pgrst, 'reload schema';