-- DRY-295. Requer 20261203173000 (enum review COMMITADO), 173100 e 173200.
-- Aditiva/reaplicável: preserva histórico/ACL/policies e contrato de upload existente.
ALTER TABLE public.task_delivery_versions ALTER COLUMN file_id DROP NOT NULL;
ALTER TABLE public.task_delivery_versions
  ADD COLUMN IF NOT EXISTS delivery_url text,
  ADD COLUMN IF NOT EXISTS delivery_description text;
ALTER TABLE public.task_delivery_versions DROP CONSTRAINT IF EXISTS check_task_delivery_payload;
ALTER TABLE public.task_delivery_versions ADD CONSTRAINT check_task_delivery_payload CHECK (
  (file_id IS NOT NULL AND delivery_url IS NULL AND delivery_description IS NULL)
  OR (file_id IS NULL AND (delivery_url IS NOT NULL OR delivery_description IS NOT NULL)
    AND (delivery_url IS NULL OR (delivery_url ~* '^https?://[^[:space:]<>"]+$' AND char_length(delivery_url) <= 2000))
    AND (delivery_description IS NULL OR char_length(btrim(delivery_description, E' \t\r\n')) BETWEEN 1 AND 5000))
);
COMMENT ON TABLE public.task_delivery_versions IS 'tarefas: histórico imutável de entregas Design por arquivo OU link/descrição; uma atual; escrita só pelas RPCs de registro.';
COMMENT ON COLUMN public.task_delivery_versions.delivery_url IS 'Link http/https sem espaços, até 2000 caracteres; não buscado pelo servidor. Mutuamente exclusivo com file_id.';
COMMENT ON COLUMN public.task_delivery_versions.delivery_description IS 'Descrição em texto simples (1..5000 caracteres); sozinha ou acompanhando link. Mutuamente exclusiva com file_id.';

-- Replaces only the workflow guard body; historical migration remains untouched.
-- A type conversion is also entry into Design, even if status did not change.
CREATE OR REPLACE FUNCTION public.guard_design_workflow()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF current_user IN ('authenticated','anon') AND NEW.task_kind='design'
     AND OLD.task_kind='general' AND NEW.status IN ('review','done') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Para converter Geral em Design, informe um status inicial fora de revisão/conclusão: todo ou doing.';
  END IF;
  IF current_user IN ('authenticated','anon') AND (
      NEW.design_approved_version_id IS DISTINCT FROM OLD.design_approved_version_id
      OR NEW.design_approved_by IS DISTINCT FROM OLD.design_approved_by
      OR NEW.design_approved_at IS DISTINCT FROM OLD.design_approved_at) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='A aprovação do design só muda pelo fluxo de revisão.';
  END IF;
  IF NEW.task_kind='design' AND current_user IN ('authenticated','anon') AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status='review' OR (OLD.task_kind='design' AND OLD.status='review') THEN
      RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Use o fluxo de revisão do design para entrar ou sair de Em revisão.';
    END IF;
    IF NEW.status='done' AND NEW.design_approved_version_id IS NULL THEN
      RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Tarefa de design só conclui com aprovação da versão atual.';
    END IF;
  END IF;
  IF current_user IN ('authenticated','anon') AND NEW.task_kind IS DISTINCT FROM OLD.task_kind
     AND EXISTS (SELECT 1 FROM public.task_delivery_versions v WHERE v.task_id=NEW.id) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Tarefa com entregas versionadas não muda de tipo.';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.register_design_delivery_version(
  p_task_id uuid, p_delivery_url text DEFAULT NULL,
  p_delivery_description text DEFAULT NULL, p_note text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_task public.tasks%ROWTYPE; v_id uuid; v_no integer;
BEGIN
  SELECT * INTO v_task FROM public.tasks WHERE id=p_task_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR NOT public.can_write_task(p_task_id)
     OR NOT public.design_profile_can_access(auth.uid(),v_task.operation_id,v_task.area_id) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Sem permissão para enviar entrega nesta tarefa.';
  END IF;
  IF v_task.task_kind IS DISTINCT FROM 'design' THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Entregas versionadas existem só em tarefa de design.';
  END IF;
  -- NULL é ausência, vazio não é payload; condições explícitas para falhar fechado.
  IF (p_delivery_url IS NULL AND p_delivery_description IS NULL)
     OR (p_delivery_url IS NOT NULL AND (p_delivery_url !~* '^https?://[^[:space:]<>"]+$' OR char_length(p_delivery_url)>2000))
     OR (p_delivery_description IS NOT NULL AND char_length(btrim(p_delivery_description,E' \t\r\n')) NOT BETWEEN 1 AND 5000) THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Entrega inválida: informe link http/https sem espaços (até 2000 caracteres) ou descrição não vazia (até 5000 caracteres).';
  END IF;
  IF p_note IS NOT NULL AND char_length(p_note)>2000 THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Nota da versão muito longa.';
  END IF;
  SELECT coalesce(max(version_no),0)+1 INTO v_no FROM public.task_delivery_versions WHERE task_id=p_task_id;
  UPDATE public.task_delivery_versions SET is_current=false WHERE task_id=p_task_id AND is_current;
  INSERT INTO public.task_delivery_versions(task_id,version_no,delivery_url,delivery_description,note,created_by)
    VALUES (p_task_id,v_no,p_delivery_url,p_delivery_description,nullif(trim(p_note),''),auth.uid()) RETURNING id INTO v_id;
  UPDATE public.tasks SET design_approved_version_id=NULL,design_approved_by=NULL,design_approved_at=NULL,
    status=CASE WHEN status IN ('review','done') THEN 'doing'::public.task_status ELSE status END WHERE id=p_task_id;
  INSERT INTO public.task_review_events(task_id,version_id,action,actor_profile_id)
    VALUES (p_task_id,v_id,'version_added',auth.uid());
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.register_design_delivery_version(uuid,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.register_design_delivery_version(uuid,text,text,text) TO authenticated;
COMMENT ON FUNCTION public.register_design_delivery_version(uuid,text,text,text) IS 'tarefas: registra link/descrição sob lock da tarefa; auth.uid autoritativo; invalida aprovação atomicamente; não decide revisão.';
NOTIFY pgrst, 'reload schema';

-- Leitura em lote limitado: uma versão atual e último evento dessa versão, nunca histórico ilimitado.
-- INVOKER mantém RLS do usuário tanto nas tarefas quanto nas entregas/eventos.
-- The candidate is unapplied; changing its OUT columns needs DROP on reapplication.
DROP FUNCTION IF EXISTS public.get_design_delivery_summaries(uuid[]);
CREATE FUNCTION public.get_design_delivery_summaries(p_task_ids uuid[])
RETURNS TABLE(task_id uuid, task_snapshot jsonb, current_delivery_version jsonb, review jsonb)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public AS $$
BEGIN
  IF p_task_ids IS NULL OR cardinality(p_task_ids)>50 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Consulte no máximo 50 tarefas por lote.';
  END IF;
  RETURN QUERY
  SELECT t.id,
    -- Exactly the task columns already exposed by MCP; no future/private columns.
    jsonb_build_object(
      'id',t.id,'frente_id',t.frente_id,'operation_id',t.operation_id,'area_id',t.area_id,
      'title',t.title,'description',t.description,'status',t.status,'parent_task_id',t.parent_task_id,
      'start_date',t.start_date,'due_date',t.due_date,'tags',t.tags,'quick_win_id',t.quick_win_id,
      'sla_incident_id',t.sla_incident_id,'created_at',t.created_at,'updated_at',t.updated_at,'completed_at',t.completed_at,
      'task_kind',t.task_kind,'design_briefing',t.design_briefing,'design_copy',t.design_copy,'design_format',t.design_format,
      'design_dimensions',t.design_dimensions,'design_quantity',t.design_quantity,'design_reviewer_id',t.design_reviewer_id,
      'design_approved_version_id',t.design_approved_version_id,'design_approved_by',t.design_approved_by,'design_approved_at',t.design_approved_at),
    CASE WHEN v.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id',v.id,'version_no',v.version_no,'file_id',v.file_id,'delivery_url',v.delivery_url,
      'delivery_description',v.delivery_description,'note',v.note,'created_by',v.created_by,'created_at',v.created_at) END,
    jsonb_build_object('state',CASE
      WHEN v.id IS NULL THEN 'not_submitted'
      WHEN t.design_approved_version_id=v.id THEN 'approved'
      WHEN t.status='review' THEN 'in_review'
      WHEN e.action='changes_requested' THEN 'changes_requested'
      ELSE 'pending' END,
      'version_id',v.id,'reviewer_id',t.design_reviewer_id,
      'approved_version_id',t.design_approved_version_id,'approved_by',t.design_approved_by,'approved_at',t.design_approved_at)
  FROM public.tasks t
  LEFT JOIN public.task_delivery_versions v ON v.task_id=t.id AND v.is_current
  LEFT JOIN LATERAL (
    SELECT ev.action FROM public.task_review_events ev WHERE ev.version_id=v.id
      AND ev.task_id=t.id ORDER BY ev.created_at DESC, ev.id DESC LIMIT 1
  ) e ON true
  WHERE t.id=ANY(p_task_ids) AND t.task_kind='design';
END $$;
REVOKE ALL ON FUNCTION public.get_design_delivery_summaries(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_design_delivery_summaries(uuid[]) TO authenticated;
COMMENT ON FUNCTION public.get_design_delivery_summaries(uuid[]) IS 'tarefas: resumo consistente da entrega/revisão atual, lote <=50, SECURITY INVOKER/RLS, sem download URLs.';
NOTIFY pgrst, 'reload schema';
