-- Biblioteca global de modelos de tarefa (fora de Operações).
-- Depende de task_status_catalog (20261218193000).

CREATE TABLE IF NOT EXISTS public.task_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  category text,
  tags text[],
  archived_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_task_templates_created_by FOREIGN KEY (created_by)
    REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT check_task_templates_name_length CHECK (char_length(trim(name)) >= 3)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_task_templates_name_active
  ON public.task_templates (lower(trim(name)))
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_task_templates_category
  ON public.task_templates (category)
  WHERE archived_at IS NULL;

COMMENT ON TABLE public.task_templates IS
  'tarefas: biblioteca global de modelos reutilizáveis fora de Operações. Arquivo via archived_at; não aparece em board de entrega.';
COMMENT ON COLUMN public.task_templates.category IS
  'tarefas: agrupamento livre (ex: onboarding, creative). Opcional.';
COMMENT ON COLUMN public.task_templates.tags IS
  'tarefas: etiquetas livres para busca; sem catálogo fixo.';

DROP TRIGGER IF EXISTS trg_task_templates_updated_at ON public.task_templates;
CREATE TRIGGER trg_task_templates_updated_at
  BEFORE UPDATE ON public.task_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.task_template_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL,
  parent_item_id uuid,
  title text NOT NULL,
  description text,
  task_kind text NOT NULL DEFAULT 'general',
  due_offset_days integer,
  sort_order integer NOT NULL DEFAULT 0,
  default_status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_task_template_items_template FOREIGN KEY (template_id)
    REFERENCES public.task_templates(id) ON DELETE CASCADE,
  CONSTRAINT fk_task_template_items_parent FOREIGN KEY (parent_item_id)
    REFERENCES public.task_template_items(id) ON DELETE CASCADE,
  CONSTRAINT fk_task_template_items_default_status FOREIGN KEY (default_status)
    REFERENCES public.task_status_catalog(key),
  CONSTRAINT check_task_template_items_title CHECK (char_length(trim(title)) >= 3),
  CONSTRAINT check_task_template_items_kind CHECK (task_kind IN ('general', 'design')),
  CONSTRAINT check_task_template_items_offset CHECK (
    due_offset_days IS NULL OR due_offset_days >= 0 AND due_offset_days <= 3660
  )
);

-- Ambientes que criaram a coluna como enum antes do catálogo (branch antigo).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'task_template_items'
      AND column_name = 'default_status' AND udt_name = 'task_status'
  ) THEN
    ALTER TABLE public.task_template_items ALTER COLUMN default_status DROP DEFAULT;
    ALTER TABLE public.task_template_items
      ALTER COLUMN default_status TYPE text USING default_status::text;
  END IF;
END $$;

ALTER TABLE public.task_template_items DROP CONSTRAINT IF EXISTS fk_task_template_items_default_status;
ALTER TABLE public.task_template_items
  ADD CONSTRAINT fk_task_template_items_default_status
  FOREIGN KEY (default_status) REFERENCES public.task_status_catalog(key);

CREATE INDEX IF NOT EXISTS idx_task_template_items_template_sort
  ON public.task_template_items (template_id, sort_order, created_at);

COMMENT ON TABLE public.task_template_items IS
  'tarefas: itens ordenados do modelo (tarefa + subtarefa). Hierarquia de um nível via parent_item_id.';
COMMENT ON COLUMN public.task_template_items.due_offset_days IS
  'tarefas: prazo relativo D+N a partir da data base na aplicação do modelo.';
COMMENT ON COLUMN public.task_template_items.default_status IS
  'tarefas: FK task_status_catalog.key; null → todo na aplicação.';

DROP TRIGGER IF EXISTS trg_task_template_items_updated_at ON public.task_template_items;
CREATE TRIGGER trg_task_template_items_updated_at
  BEFORE UPDATE ON public.task_template_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.enforce_task_template_item_parent()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_parent_template uuid;
  v_parent_has_parent boolean;
BEGIN
  IF NEW.parent_item_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT template_id, (parent_item_id IS NOT NULL)
    INTO v_parent_template, v_parent_has_parent
  FROM public.task_template_items
  WHERE id = NEW.parent_item_id;

  IF v_parent_template IS NULL THEN
    RAISE EXCEPTION 'Subitem referencia tarefa-pai inexistente no modelo.';
  END IF;
  IF v_parent_template <> NEW.template_id THEN
    RAISE EXCEPTION 'Subitem deve pertencer ao mesmo modelo que a tarefa-pai.';
  END IF;
  IF v_parent_has_parent THEN
    RAISE EXCEPTION 'Apenas um nível de subtarefas é suportado no modelo.';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.id = NEW.parent_item_id THEN
    RAISE EXCEPTION 'Tarefa do modelo não pode ser pai de si mesma.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_task_template_item_parent ON public.task_template_items;
CREATE TRIGGER enforce_task_template_item_parent
  BEFORE INSERT OR UPDATE OF parent_item_id, template_id ON public.task_template_items
  FOR EACH ROW EXECUTE FUNCTION public.enforce_task_template_item_parent();

ALTER TABLE public.task_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_template_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS task_templates_authenticated_select ON public.task_templates;
CREATE POLICY task_templates_authenticated_select ON public.task_templates
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS task_templates_authenticated_insert ON public.task_templates;
CREATE POLICY task_templates_authenticated_insert ON public.task_templates
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS task_templates_authenticated_update ON public.task_templates;
CREATE POLICY task_templates_authenticated_update ON public.task_templates
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS task_template_items_authenticated_select ON public.task_template_items;
CREATE POLICY task_template_items_authenticated_select ON public.task_template_items
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS task_template_items_authenticated_insert ON public.task_template_items;
CREATE POLICY task_template_items_authenticated_insert ON public.task_template_items
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS task_template_items_authenticated_update ON public.task_template_items;
CREATE POLICY task_template_items_authenticated_update ON public.task_template_items
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS task_template_items_authenticated_delete ON public.task_template_items;
CREATE POLICY task_template_items_authenticated_delete ON public.task_template_items
  FOR DELETE TO authenticated USING (true);

NOTIFY pgrst, 'reload schema';