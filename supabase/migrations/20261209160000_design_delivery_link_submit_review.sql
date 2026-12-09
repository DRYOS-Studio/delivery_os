-- Entrega Design por link/descrição passa a enviar à revisão na mesma transação (alinha MCP e bancada).
-- Requer 20261203204500_mcp_design_delivery_versions.sql (ou equivalente já aplicado).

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
  UPDATE public.tasks SET status='review'::public.task_status WHERE id=p_task_id;
  INSERT INTO public.task_review_events(task_id,version_id,action,actor_profile_id)
    VALUES (p_task_id,v_id,'version_added',auth.uid());
  INSERT INTO public.task_review_events(task_id,version_id,action,actor_profile_id)
    VALUES (p_task_id,v_id,'submitted',auth.uid());
  RETURN v_id;
END $$;

COMMENT ON FUNCTION public.register_design_delivery_version(uuid,text,text,text) IS 'tarefas: registra link/descrição, invalida aprovação e envia à revisão (status review) na mesma transação; auth.uid autoritativo.';
NOTIFY pgrst, 'reload schema';