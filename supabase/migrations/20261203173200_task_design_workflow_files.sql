-- DRY-294 + DRY-291 + DRY-293: revisão de design, versões, checklist, referências e arquivos privados.
-- Requer 20261203173000 COMMITADA antes (usa task_status 'review'). Reaplicável; não apaga dados.

CREATE OR REPLACE FUNCTION public.can_write_task(t_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tasks t WHERE t.id=t_id AND (
      (t.area_id IS NULL AND public.can_see_operation(t.operation_id))
      OR (t.area_id IS NOT NULL AND (public.is_admin() OR (
        public.can_see_operation(t.operation_id) AND public.user_in_area(t.area_id)
        AND public.area_can_reach_operation(t.area_id,t.operation_id))))
    )
  );
$$;
REVOKE ALL ON FUNCTION public.can_write_task(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_write_task(uuid) TO authenticated;
COMMENT ON FUNCTION public.can_write_task(uuid) IS 'auth/scope: mesma regra de escrita da policy de tasks; leitura por área concedida não basta.';

-- Comentários passam a exigir escrita real na tarefa (antes bastava leitura).
DROP POLICY IF EXISTS task_comments_scoped_insert ON public.task_comments;
CREATE POLICY task_comments_scoped_insert ON public.task_comments FOR INSERT TO authenticated
  WITH CHECK (public.can_write_task(task_id) AND author_profile_id = auth.uid());
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='uq_task_comments_id_task') THEN
    ALTER TABLE public.task_comments ADD CONSTRAINT uq_task_comments_id_task UNIQUE (id, task_id);
  END IF;
END $$;

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS design_approved_version_id uuid,
  ADD COLUMN IF NOT EXISTS design_approved_by uuid REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS design_approved_at timestamptz;

CREATE TABLE IF NOT EXISTS public.task_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  comment_id uuid,
  purpose text NOT NULL,
  storage_path text NOT NULL UNIQUE,
  filename text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL,
  uploaded_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT task_files_comment FOREIGN KEY (comment_id, task_id) REFERENCES public.task_comments(id, task_id) ON DELETE RESTRICT,
  CONSTRAINT task_files_purpose CHECK ((purpose='comment' AND comment_id IS NOT NULL) OR (purpose IN ('reference','delivery') AND comment_id IS NULL)),
  CONSTRAINT task_files_path CHECK (storage_path = task_id::text || '/' || id::text),
  CONSTRAINT task_files_size CHECK (size_bytes BETWEEN 1 AND 5242880),
  CONSTRAINT task_files_mime CHECK (mime_type IN ('image/png','image/jpeg','image/webp','image/gif','application/pdf','application/zip')),
  CONSTRAINT task_files_name CHECK (char_length(filename) BETWEEN 1 AND 180 AND filename !~ '[/\\[:cntrl:]]')
);
CREATE INDEX IF NOT EXISTS idx_task_files_task ON public.task_files(task_id, created_at);
CREATE INDEX IF NOT EXISTS idx_task_files_comment ON public.task_files(comment_id) WHERE comment_id IS NOT NULL;
ALTER TABLE public.task_files ADD COLUMN IF NOT EXISTS verified_at timestamptz;
COMMENT ON TABLE public.task_files IS 'tarefas: metadados de arquivo privado (bucket task-comment-files). Caminho <task_id>/<file_id>; 5 MiB; tipos binários permitidos; nunca público. Visível a terceiros só após verified_at.';
COMMENT ON COLUMN public.task_files.verified_at IS 'tarefas: preenchido por finalize_task_file depois que o servidor conferiu tamanho e assinatura do objeto. Pendente só aparece ao próprio uploader.';
ALTER TABLE public.task_files ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_files_select ON public.task_files;
CREATE POLICY task_files_select ON public.task_files FOR SELECT TO authenticated USING (public.can_see_task(task_id) AND (verified_at IS NOT NULL OR uploaded_by=auth.uid() OR public.is_admin()));
DROP POLICY IF EXISTS task_files_insert ON public.task_files;
CREATE POLICY task_files_insert ON public.task_files FOR INSERT TO authenticated
  WITH CHECK (uploaded_by=auth.uid() AND public.can_write_task(task_id)
    AND (comment_id IS NULL OR EXISTS (SELECT 1 FROM public.task_comments c WHERE c.id=comment_id AND c.task_id=task_files.task_id AND c.author_profile_id=auth.uid())));
REVOKE UPDATE ON public.task_files FROM authenticated, anon;

CREATE OR REPLACE FUNCTION public.enforce_task_comment_file_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.comment_id IS NOT NULL THEN
    PERFORM 1 FROM public.task_comments WHERE id=NEW.comment_id FOR UPDATE;
    IF (SELECT count(*) FROM public.task_files WHERE comment_id=NEW.comment_id) >= 5 THEN
      RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Cada comentário aceita no máximo 5 arquivos.';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS enforce_task_comment_file_limit ON public.task_files;
CREATE TRIGGER enforce_task_comment_file_limit BEFORE INSERT ON public.task_files FOR EACH ROW EXECUTE FUNCTION public.enforce_task_comment_file_limit();

CREATE TABLE IF NOT EXISTS public.task_delivery_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  version_no integer NOT NULL CHECK (version_no > 0),
  file_id uuid NOT NULL UNIQUE REFERENCES public.task_files(id) ON DELETE RESTRICT,
  note text CHECK (note IS NULL OR char_length(note) <= 2000),
  is_current boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_task_delivery_version UNIQUE (task_id, version_no)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_task_delivery_current ON public.task_delivery_versions(task_id) WHERE is_current;
COMMENT ON TABLE public.task_delivery_versions IS 'tarefas: histórico imutável de entregas de design. Escrita só por create_design_delivery_version; uma versão atual por tarefa.';
ALTER TABLE public.task_delivery_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_delivery_versions_select ON public.task_delivery_versions;
CREATE POLICY task_delivery_versions_select ON public.task_delivery_versions FOR SELECT TO authenticated USING (public.can_see_task(task_id));
REVOKE INSERT, UPDATE, DELETE ON public.task_delivery_versions FROM authenticated, anon;
DROP POLICY IF EXISTS task_files_delete ON public.task_files;
CREATE POLICY task_files_delete ON public.task_files FOR DELETE TO authenticated
  USING (public.can_see_task(task_id) AND (uploaded_by=auth.uid() OR public.is_admin())
    AND NOT EXISTS (SELECT 1 FROM public.task_delivery_versions v WHERE v.file_id=task_files.id));
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_tasks_design_approved_version') THEN
    ALTER TABLE public.tasks ADD CONSTRAINT fk_tasks_design_approved_version FOREIGN KEY (design_approved_version_id) REFERENCES public.task_delivery_versions(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.task_review_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  version_id uuid REFERENCES public.task_delivery_versions(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('submitted','approved','changes_requested','version_added')),
  reason text CHECK (reason IS NULL OR char_length(reason) <= 2000),
  actor_profile_id uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_review_events_task ON public.task_review_events(task_id, created_at);
COMMENT ON TABLE public.task_review_events IS 'tarefas: trilha auditável da revisão interna de design; autor vem de auth.uid() nas RPCs.';
ALTER TABLE public.task_review_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_review_events_select ON public.task_review_events;
CREATE POLICY task_review_events_select ON public.task_review_events FOR SELECT TO authenticated USING (public.can_see_task(task_id));
REVOKE INSERT, UPDATE, DELETE ON public.task_review_events FROM authenticated, anon;

CREATE TABLE IF NOT EXISTS public.task_design_references (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  url text NOT NULL,
  label text NOT NULL,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT task_design_references_url CHECK (url ~* '^https?://[^[:space:]<>"]+$' AND char_length(url) <= 2000),
  CONSTRAINT task_design_references_label CHECK (char_length(trim(label)) BETWEEN 1 AND 200)
);
COMMENT ON TABLE public.task_design_references IS 'tarefas: links de referência http/https de uma tarefa de design.';
ALTER TABLE public.task_design_references ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_design_references_select ON public.task_design_references;
CREATE POLICY task_design_references_select ON public.task_design_references FOR SELECT TO authenticated USING (public.can_see_task(task_id));
DROP POLICY IF EXISTS task_design_references_insert ON public.task_design_references;
CREATE POLICY task_design_references_insert ON public.task_design_references FOR INSERT TO authenticated WITH CHECK (created_by=auth.uid() AND public.can_write_task(task_id));
DROP POLICY IF EXISTS task_design_references_delete ON public.task_design_references;
CREATE POLICY task_design_references_delete ON public.task_design_references FOR DELETE TO authenticated USING (public.can_write_task(task_id) AND (created_by=auth.uid() OR public.is_admin()));
REVOKE UPDATE ON public.task_design_references FROM authenticated, anon;

CREATE TABLE IF NOT EXISTS public.task_checklist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (char_length(trim(label)) BETWEEN 1 AND 300),
  done boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.task_checklist_items IS 'tarefas: checklist persistido por tarefa; escrita por quem escreve na tarefa.';
ALTER TABLE public.task_checklist_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_checklist_items_select ON public.task_checklist_items;
CREATE POLICY task_checklist_items_select ON public.task_checklist_items FOR SELECT TO authenticated USING (public.can_see_task(task_id));
DROP POLICY IF EXISTS task_checklist_items_insert ON public.task_checklist_items;
CREATE POLICY task_checklist_items_insert ON public.task_checklist_items FOR INSERT TO authenticated WITH CHECK (created_by=auth.uid() AND public.can_write_task(task_id));
DROP POLICY IF EXISTS task_checklist_items_update ON public.task_checklist_items;
CREATE POLICY task_checklist_items_update ON public.task_checklist_items FOR UPDATE TO authenticated USING (public.can_write_task(task_id)) WITH CHECK (public.can_write_task(task_id));
DROP POLICY IF EXISTS task_checklist_items_delete ON public.task_checklist_items;
CREATE POLICY task_checklist_items_delete ON public.task_checklist_items FOR DELETE TO authenticated USING (public.can_write_task(task_id));
DROP TRIGGER IF EXISTS set_task_checklist_items_updated_at ON public.task_checklist_items;
CREATE TRIGGER set_task_checklist_items_updated_at BEFORE UPDATE ON public.task_checklist_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE OR REPLACE FUNCTION public.freeze_checklist_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.task_id <> OLD.task_id OR NEW.created_by <> OLD.created_by THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Item do checklist não pode mudar de tarefa/autor.'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS freeze_checklist_scope ON public.task_checklist_items;
CREATE TRIGGER freeze_checklist_scope BEFORE UPDATE ON public.task_checklist_items FOR EACH ROW EXECUTE FUNCTION public.freeze_checklist_scope();

-- Clientes autenticados não forjam revisão/aprovação de design por UPDATE direto.
CREATE OR REPLACE FUNCTION public.guard_design_workflow()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF current_user IN ('authenticated','anon') AND (
      NEW.design_approved_version_id IS DISTINCT FROM OLD.design_approved_version_id
      OR NEW.design_approved_by IS DISTINCT FROM OLD.design_approved_by
      OR NEW.design_approved_at IS DISTINCT FROM OLD.design_approved_at) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='A aprovação do design só muda pelo fluxo de revisão.';
  END IF;
  IF NEW.task_kind='design' AND current_user IN ('authenticated','anon') AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status='review' OR OLD.status='review' THEN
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
DROP TRIGGER IF EXISTS guard_design_workflow ON public.tasks;
CREATE TRIGGER guard_design_workflow BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.guard_design_workflow();

CREATE OR REPLACE FUNCTION public.guard_design_insert()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF current_user IN ('authenticated','anon') AND (NEW.design_approved_version_id IS NOT NULL OR NEW.design_approved_by IS NOT NULL OR NEW.design_approved_at IS NOT NULL
      OR (NEW.task_kind='design' AND NEW.status IN ('review','done'))) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Tarefa de design começa fora de revisão e sem aprovação.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_design_insert ON public.tasks;
CREATE TRIGGER guard_design_insert BEFORE INSERT ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.guard_design_insert();

CREATE OR REPLACE FUNCTION public.create_design_delivery_version(p_task_id uuid, p_file_id uuid, p_note text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_task public.tasks%ROWTYPE; v_id uuid; v_no integer;
BEGIN
  SELECT * INTO v_task FROM public.tasks WHERE id=p_task_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR NOT public.can_write_task(p_task_id) OR NOT public.design_profile_can_access(auth.uid(), v_task.operation_id, v_task.area_id) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Sem permissão para enviar entrega nesta tarefa.';
  END IF;
  IF v_task.task_kind <> 'design' THEN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Entregas versionadas existem só em tarefa de design.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.task_files f WHERE f.id=p_file_id AND f.task_id=p_task_id AND f.purpose='delivery' AND f.uploaded_by=auth.uid() AND f.verified_at IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.task_delivery_versions WHERE file_id=p_file_id) THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Use um arquivo de entrega novo, enviado por você nesta tarefa.';
  END IF;
  IF p_note IS NOT NULL AND char_length(p_note) > 2000 THEN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Nota da versão muito longa.'; END IF;
  SELECT coalesce(max(version_no),0)+1 INTO v_no FROM public.task_delivery_versions WHERE task_id=p_task_id;
  UPDATE public.task_delivery_versions SET is_current=false WHERE task_id=p_task_id AND is_current;
  INSERT INTO public.task_delivery_versions(task_id,version_no,file_id,note,created_by)
    VALUES (p_task_id,v_no,p_file_id,nullif(trim(p_note),''),auth.uid()) RETURNING id INTO v_id;
  UPDATE public.tasks SET design_approved_version_id=NULL, design_approved_by=NULL, design_approved_at=NULL,
    status=CASE WHEN status IN ('review','done') THEN 'doing'::public.task_status ELSE status END
    WHERE id=p_task_id;
  INSERT INTO public.task_review_events(task_id,version_id,action,actor_profile_id) VALUES (p_task_id,v_id,'version_added',auth.uid());
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.submit_design_review(p_task_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_task public.tasks%ROWTYPE; v_version uuid;
BEGIN
  SELECT * INTO v_task FROM public.tasks WHERE id=p_task_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR NOT public.can_write_task(p_task_id) OR NOT public.design_profile_can_access(auth.uid(), v_task.operation_id, v_task.area_id) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Sem permissão para enviar esta tarefa para revisão.';
  END IF;
  IF v_task.task_kind <> 'design' THEN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Envio formal só em tarefa de design.'; END IF;
  SELECT id INTO v_version FROM public.task_delivery_versions WHERE task_id=p_task_id AND is_current;
  IF v_version IS NULL THEN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Envie uma entrega atual antes de pedir revisão.'; END IF;
  IF v_task.status IN ('review','done') THEN RAISE EXCEPTION USING ERRCODE='40001', MESSAGE='A tarefa já está em revisão ou concluída.'; END IF;
  UPDATE public.tasks SET status='review' WHERE id=p_task_id;
  INSERT INTO public.task_review_events(task_id,version_id,action,actor_profile_id) VALUES (p_task_id,v_version,'submitted',auth.uid());
  RETURN v_version;
END $$;

CREATE OR REPLACE FUNCTION public.decide_design_review(p_task_id uuid, p_version_id uuid, p_decision text, p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_task public.tasks%ROWTYPE; v_current uuid; v_event uuid;
BEGIN
  SELECT * INTO v_task FROM public.tasks WHERE id=p_task_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR NOT public.can_see_task(p_task_id)
     OR NOT (auth.uid()=v_task.design_reviewer_id OR public.is_admin())
     OR NOT public.design_profile_can_access(auth.uid(), v_task.operation_id, v_task.area_id) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Só o revisor designado ou admin decide esta revisão.';
  END IF;
  IF p_decision NOT IN ('approved','changes_requested') THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Decisão inválida.'; END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) < 2 OR char_length(p_reason) > 2000 THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Motivo obrigatório (2 a 2000 caracteres).';
  END IF;
  IF v_task.status <> 'review' THEN RAISE EXCEPTION USING ERRCODE='40001', MESSAGE='A tarefa não está Em revisão; atualize a página.'; END IF;
  SELECT id INTO v_current FROM public.task_delivery_versions WHERE task_id=p_task_id AND is_current;
  IF v_current IS DISTINCT FROM p_version_id THEN RAISE EXCEPTION USING ERRCODE='40001', MESSAGE='A versão mudou; revise a versão atual.'; END IF;
  IF p_decision='approved' THEN
    UPDATE public.tasks SET status='done', design_approved_version_id=v_current, design_approved_by=auth.uid(), design_approved_at=now() WHERE id=p_task_id;
  ELSE
    UPDATE public.tasks SET status='doing', design_approved_version_id=NULL, design_approved_by=NULL, design_approved_at=NULL WHERE id=p_task_id;
  END IF;
  INSERT INTO public.task_review_events(task_id,version_id,action,reason,actor_profile_id)
    VALUES (p_task_id,v_current,p_decision,trim(p_reason),auth.uid()) RETURNING id INTO v_event;
  RETURN v_event;
END $$;
REVOKE ALL ON FUNCTION public.create_design_delivery_version(uuid,uuid,text), public.submit_design_review(uuid), public.decide_design_review(uuid,uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_design_delivery_version(uuid,uuid,text), public.submit_design_review(uuid), public.decide_design_review(uuid,uuid,text,text) TO authenticated;

-- Bucket privado e policies de Storage ancoradas nos metadados.
INSERT INTO storage.buckets(id,name,public) VALUES ('task-comment-files','task-comment-files',false)
ON CONFLICT (id) DO UPDATE SET public=false;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='storage' AND table_name='buckets' AND column_name='file_size_limit') THEN
    EXECUTE $q$UPDATE storage.buckets SET file_size_limit=5242880 WHERE id='task-comment-files'$q$;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='storage' AND table_name='buckets' AND column_name='allowed_mime_types') THEN
    EXECUTE $q$UPDATE storage.buckets SET allowed_mime_types=ARRAY['image/png','image/jpeg','image/webp','image/gif','application/pdf','application/zip'] WHERE id='task-comment-files'$q$;
  END IF;
END $$;
DROP POLICY IF EXISTS task_files_objects_select ON storage.objects;
CREATE POLICY task_files_objects_select ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id='task-comment-files' AND EXISTS (SELECT 1 FROM public.task_files f WHERE f.storage_path=storage.objects.name AND public.can_see_task(f.task_id)
    AND (f.verified_at IS NOT NULL OR f.uploaded_by=auth.uid() OR public.is_admin())));
DROP POLICY IF EXISTS task_files_objects_insert ON storage.objects;
CREATE POLICY task_files_objects_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id='task-comment-files' AND EXISTS (SELECT 1 FROM public.task_files f WHERE f.storage_path=storage.objects.name AND f.uploaded_by=auth.uid()
    AND f.verified_at IS NULL AND public.can_write_task(f.task_id)));
NOTIFY pgrst, 'reload schema';

-- Marca verificado o arquivo PENDENTE do próprio uploader cujo objeto existe.
-- Limite declarado: a assinatura binária é conferida pelo servidor da aplicação antes desta chamada;
-- o Postgres confere dono, escopo, existência do objeto e coerência tipo/tamanho com os metadados.
CREATE OR REPLACE FUNCTION public.finalize_task_file(p_file_id uuid, p_mime text, p_size bigint)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_file public.task_files%ROWTYPE;
BEGIN
  SELECT * INTO v_file FROM public.task_files WHERE id=p_file_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR v_file.uploaded_by <> auth.uid() OR NOT public.can_write_task(v_file.task_id) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Sem permissão para confirmar este arquivo.';
  END IF;
  IF v_file.verified_at IS NOT NULL OR v_file.mime_type <> p_mime OR v_file.size_bytes <> p_size
     OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id='task-comment-files' AND o.name=v_file.storage_path) THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Arquivo não confere com o envio registrado.';
  END IF;
  UPDATE public.task_files SET verified_at=now() WHERE id=p_file_id;
  RETURN p_file_id;
END $$;
REVOKE ALL ON FUNCTION public.finalize_task_file(uuid,text,bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finalize_task_file(uuid,text,bigint) TO authenticated;
DROP POLICY IF EXISTS task_files_objects_delete ON storage.objects;
CREATE POLICY task_files_objects_delete ON storage.objects FOR DELETE TO authenticated USING (
  bucket_id='task-comment-files' AND EXISTS (SELECT 1 FROM public.task_files f WHERE f.storage_path=storage.objects.name AND public.can_see_task(f.task_id)
    AND (f.uploaded_by=auth.uid() OR public.is_admin())
    AND NOT EXISTS (SELECT 1 FROM public.task_delivery_versions v WHERE v.file_id=f.id)));
NOTIFY pgrst, 'reload schema';
