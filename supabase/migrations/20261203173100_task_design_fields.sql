-- DRY-294: campos internos tipados, sem alterar tarefas existentes/atribuições.
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS task_kind text NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS design_briefing text,
  ADD COLUMN IF NOT EXISTS design_copy text,
  ADD COLUMN IF NOT EXISTS design_format text,
  ADD COLUMN IF NOT EXISTS design_dimensions text,
  ADD COLUMN IF NOT EXISTS design_quantity integer,
  ADD COLUMN IF NOT EXISTS design_reviewer_id uuid REFERENCES public.profiles(id);
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS check_tasks_kind;
ALTER TABLE public.tasks ADD CONSTRAINT check_tasks_kind CHECK (task_kind IN ('general','design'));
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS check_tasks_design;
ALTER TABLE public.tasks ADD CONSTRAINT check_tasks_design CHECK (
  task_kind <> 'design' OR (
    design_briefing IS NOT NULL AND char_length(trim(design_briefing)) BETWEEN 1 AND 5000
    AND design_copy IS NOT NULL AND char_length(trim(design_copy)) BETWEEN 1 AND 5000
    AND design_format IS NOT NULL AND char_length(trim(design_format)) BETWEEN 1 AND 5000
    AND design_dimensions IS NOT NULL AND char_length(trim(design_dimensions)) BETWEEN 1 AND 5000
    AND design_quantity IS NOT NULL AND design_quantity BETWEEN 1 AND 1000
    AND design_reviewer_id IS NOT NULL
  )
);
COMMENT ON COLUMN public.tasks.task_kind IS 'tarefas: general por padrão; design exige briefing/copy/formato/dimensões/quantidade/revisor. Não altera XOR frente/área.';
COMMENT ON COLUMN public.tasks.design_reviewer_id IS 'tarefas: profile interno com acesso real à tarefa, validado no banco; não concede membership.';

-- Alcance do profile alvo, não o papel fornecido pelo navegador. Restrita a funções internas.
CREATE OR REPLACE FUNCTION public.design_profile_can_access(p_profile_id uuid, p_operation_id uuid, p_area_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id
    WHERE p.id=p_profile_id AND p.role IN ('admin','member')
      AND (u.banned_until IS NULL OR u.banned_until <= now())
      AND (p.person_id IS NULL OR EXISTS (SELECT 1 FROM public.persons pe WHERE pe.id=p.person_id AND pe.kind='internal'))
      AND (p.role='admin' OR (
        EXISTS (SELECT 1 FROM public.operation_members om WHERE om.profile_id=p.id AND om.operation_id=p_operation_id)
        AND (p_area_id IS NULL OR (
          EXISTS (SELECT 1 FROM public.profile_areas pa WHERE pa.profile_id=p.id AND pa.area_id=p_area_id)
          AND public.area_can_reach_operation(p_area_id,p_operation_id)
        ))
      ))
  );
$$;
REVOKE ALL ON FUNCTION public.design_profile_can_access(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.validate_design_task()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.task_kind='design' AND NOT public.design_profile_can_access(NEW.design_reviewer_id,NEW.operation_id,NEW.area_id) THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Revisor inválido: escolha um perfil interno com acesso real à tarefa.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS validate_design_task ON public.tasks;
CREATE TRIGGER validate_design_task BEFORE INSERT OR UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.validate_design_task();

CREATE OR REPLACE FUNCTION public.list_design_reviewers(p_operation_id uuid, p_area_id uuid DEFAULT NULL)
RETURNS TABLE(id uuid, name text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.can_see_operation(p_operation_id) OR (p_area_id IS NOT NULL AND NOT (
    public.is_admin() OR (public.user_in_area(p_area_id) AND public.area_can_reach_operation(p_area_id,p_operation_id))
  )) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Sem permissão para consultar revisores desta tarefa.';
  END IF;
  RETURN QUERY SELECT p.id, coalesce(nullif(trim(p.name),''),nullif(trim(pe.name),''),'Perfil interno')
    FROM public.profiles p LEFT JOIN public.persons pe ON pe.id=p.person_id
    WHERE public.design_profile_can_access(p.id,p_operation_id,p_area_id)
    ORDER BY 2,p.id;
END;
$$;
REVOKE ALL ON FUNCTION public.list_design_reviewers(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.list_design_reviewers(uuid,uuid) TO authenticated;
COMMENT ON FUNCTION public.list_design_reviewers(uuid,uuid) IS 'tarefas: opções de revisor interno no escopo autorizado, somente id/nome; não lê contatos externos.';
NOTIFY pgrst, 'reload schema';
