-- Responsáveis: pessoas internas ou externas do MESMO cliente da operação.
-- Nova migration, forward-only. Nenhuma mudança na visibilidade de pessoas/contatos.
-- Reaplicável. Execute por revisão humana; não exige backfill de dados.

CREATE OR REPLACE FUNCTION public.validate_task_assignee()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.persons p
    JOIN public.tasks t ON t.id = NEW.task_id
    JOIN public.operations o ON o.id = t.operation_id
    WHERE p.id = NEW.person_id
      AND (p.kind = 'internal' OR (p.kind = 'external' AND p.client_id = o.client_id))
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Responsável inválido: selecione uma pessoa interna visível ou externa do mesmo cliente da operação.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS validate_task_assignee ON public.task_assignees;
CREATE TRIGGER validate_task_assignee BEFORE INSERT OR UPDATE ON public.task_assignees
FOR EACH ROW EXECUTE FUNCTION public.validate_task_assignee();

DROP POLICY IF EXISTS task_assignees_scoped_insert ON public.task_assignees;
CREATE POLICY task_assignees_scoped_insert ON public.task_assignees
FOR INSERT TO authenticated
WITH CHECK (
  public.can_see_task(task_id)
  AND EXISTS (
    SELECT 1 FROM public.persons p
    JOIN public.tasks t ON t.id = task_assignees.task_id
    JOIN public.operations o ON o.id = t.operation_id
    WHERE p.id = task_assignees.person_id
      AND (p.kind = 'internal' OR (p.kind = 'external' AND p.client_id = o.client_id))
  )
);

-- Uma chamada = uma transação: valida ANTES de apagar, e falha no insert
-- reverte o delete. SECURITY INVOKER mantém todas as RLS do chamador.
-- Lock na tarefa serializa substituições feitas pela RPC, não o CRUD inteiro.
CREATE OR REPLACE FUNCTION public.replace_task_assignees(p_task_id uuid, p_person_ids uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_task public.tasks%ROWTYPE;
  v_client_id uuid;
BEGIN
  SELECT * INTO v_task FROM public.tasks WHERE id = p_task_id FOR UPDATE;
  IF NOT FOUND OR NOT public.can_see_operation(v_task.operation_id)
    OR (v_task.area_id IS NOT NULL AND NOT (
      public.is_admin() OR (public.user_in_area(v_task.area_id)
        AND public.area_can_reach_operation(v_task.area_id, v_task.operation_id))
    )) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Sem permissão para alterar os responsáveis desta tarefa.';
  END IF;
  IF p_person_ids IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22004', MESSAGE = 'Informe a lista de responsáveis (vazia para remover todos).';
  END IF;
  SELECT client_id INTO v_client_id FROM public.operations WHERE id = v_task.operation_id;
  IF EXISTS (
    SELECT 1 FROM unnest(p_person_ids) AS candidate(id)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.persons p WHERE p.id = candidate.id
        AND (p.kind = 'internal' OR (p.kind = 'external' AND p.client_id = v_client_id))
    )
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Responsável inválido: selecione uma pessoa interna visível ou externa do mesmo cliente da operação.';
  END IF;
  DELETE FROM public.task_assignees WHERE task_id = p_task_id;
  INSERT INTO public.task_assignees(task_id, person_id)
    SELECT p_task_id, id FROM (SELECT DISTINCT unnest(p_person_ids) AS id) people;
END;
$$;
REVOKE ALL ON FUNCTION public.replace_task_assignees(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_task_assignees(uuid, uuid[]) TO authenticated;
COMMENT ON FUNCTION public.replace_task_assignees(uuid, uuid[]) IS
  'tarefas: substituição atômica dos responsáveis, com RLS do chamador e guard de escrita da tarefa. Externo exige persons.client_id = operations.client_id via tasks.operation_id; não há tenancy adicional. Lista vazia limpa; NULL é erro.';
COMMENT ON FUNCTION public.validate_task_assignee() IS
  'tarefas: valida pessoa interna visível ou externa do cliente da operação. Sem acesso a person_external_contacts; não altera visibilidade nem concede login ao responsável.';
NOTIFY pgrst, 'reload schema';
