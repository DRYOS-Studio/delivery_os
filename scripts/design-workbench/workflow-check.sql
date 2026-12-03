\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.assert_true(value boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT FAIL: %', label; END IF; RAISE NOTICE 'PASS %', label; END $$;
CREATE FUNCTION pg_temp.expect_error(statement text, expected_state text, reason text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE actual_state text; actual_message text;
BEGIN
  BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS actual_state=RETURNED_SQLSTATE, actual_message=MESSAGE_TEXT; END;
  IF actual_state IS DISTINCT FROM expected_state OR position(reason IN coalesce(actual_message,''))=0 THEN
    RAISE EXCEPTION 'ASSERT FAIL: expected % / %, got % / %', expected_state, reason, actual_state, actual_message;
  END IF;
  RAISE NOTICE 'PASS rejected % / %', actual_state, actual_message;
END $$;
GRANT EXECUTE ON FUNCTION pg_temp.assert_true(boolean,text), pg_temp.expect_error(text,text,text) TO authenticated, anon;
-- Fixtures: second member with access (designer), reviewer = member 22, outsider 33, partner 44.
INSERT INTO auth.users(id,email) VALUES ('55555555-5555-4555-8555-555555555555','designer@assignee.invalid');
INSERT INTO public.profiles(id,role) VALUES ('55555555-5555-4555-8555-555555555555','member') ON CONFLICT(id) DO UPDATE SET role=excluded.role;
INSERT INTO public.operation_members(profile_id,operation_id) VALUES ('55555555-5555-4555-8555-555555555555','0b000000-0000-4000-8000-000000000001');
SELECT pg_temp.assert_true(true,'fixtures');
INSERT INTO public.frentes(id,operation_id,name,cycle_type,domain,actionable_status) VALUES
('ff000000-0000-4000-8000-000000000002','0b000000-0000-4000-8000-000000000002','Other','c','infra','Aguardando revisão do responsável');
INSERT INTO public.tasks(id,operation_id,frente_id,title) VALUES
('dd000000-0000-4000-8000-000000000010','0b000000-0000-4000-8000-000000000002','ff000000-0000-4000-8000-000000000002','Outra operação');

SELECT set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',false);
SET ROLE authenticated;
-- Generic task can use review status (DRY-293) directly.
UPDATE public.tasks SET status='review' WHERE id='dd000000-0000-4000-8000-000000000001';
SELECT pg_temp.assert_true((SELECT status='review' FROM public.tasks WHERE id='dd000000-0000-4000-8000-000000000001'),'general task may enter review');
-- Design workflow cannot be forged by direct writes.
SELECT pg_temp.expect_error($q$UPDATE public.tasks SET status='review' WHERE id='dd000000-0000-4000-8000-000000000003'$q$,'42501','fluxo de revisão');
SELECT pg_temp.expect_error($q$UPDATE public.tasks SET status='done' WHERE id='dd000000-0000-4000-8000-000000000003'$q$,'42501','aprovação');
SELECT pg_temp.expect_error($q$SELECT public.submit_design_review('dd000000-0000-4000-8000-000000000003')$q$,'23514','entrega atual');
-- References/checklist scoped to task.
INSERT INTO public.task_design_references(task_id,url,label) VALUES ('dd000000-0000-4000-8000-000000000003','https://example.invalid/ref','Ref');
SELECT pg_temp.expect_error($q$INSERT INTO public.task_design_references(task_id,url,label) VALUES ('dd000000-0000-4000-8000-000000000003','javascript:alert(1)','x')$q$,'23514','task_design_references_url');
SELECT pg_temp.expect_error($q$INSERT INTO public.task_design_references(task_id,url,label) VALUES ('dd000000-0000-4000-8000-000000000010','https://example.invalid/x','x')$q$,'42501','row-level security');
INSERT INTO public.task_checklist_items(task_id,label) VALUES ('dd000000-0000-4000-8000-000000000003','Conferir margens');
UPDATE public.task_checklist_items SET done=true WHERE task_id='dd000000-0000-4000-8000-000000000003';
SELECT pg_temp.assert_true((SELECT done FROM public.task_checklist_items WHERE task_id='dd000000-0000-4000-8000-000000000003'),'checklist persisted');
-- File metadata path/limits/type are bound to the same task.
SELECT pg_temp.expect_error($q$INSERT INTO public.task_files(id,task_id,purpose,storage_path,filename,mime_type,size_bytes) VALUES ('fa000000-0000-4000-8000-000000000001','dd000000-0000-4000-8000-000000000003','delivery','dd000000-0000-4000-8000-000000000001/fa000000-0000-4000-8000-000000000001','a.png','image/png',10)$q$,'23514','task_files_path');
SELECT pg_temp.expect_error($q$INSERT INTO public.task_files(id,task_id,purpose,storage_path,filename,mime_type,size_bytes) VALUES ('fa000000-0000-4000-8000-000000000001','dd000000-0000-4000-8000-000000000003','delivery','dd000000-0000-4000-8000-000000000003/fa000000-0000-4000-8000-000000000001','a.png','image/png',5242881)$q$,'23514','task_files_size');
SELECT pg_temp.expect_error($q$INSERT INTO public.task_files(id,task_id,purpose,storage_path,filename,mime_type,size_bytes) VALUES ('fa000000-0000-4000-8000-000000000001','dd000000-0000-4000-8000-000000000003','delivery','dd000000-0000-4000-8000-000000000003/fa000000-0000-4000-8000-000000000001','a.svg','image/svg+xml',10)$q$,'23514','task_files_mime');
INSERT INTO public.task_files(id,task_id,purpose,storage_path,filename,mime_type,size_bytes) VALUES
('fa000000-0000-4000-8000-000000000001','dd000000-0000-4000-8000-000000000003','delivery','dd000000-0000-4000-8000-000000000003/fa000000-0000-4000-8000-000000000001','v1.png','image/png',5242880);
SELECT pg_temp.assert_true(true,'exact 5 MiB accepted');
INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('task-comment-files','dd000000-0000-4000-8000-000000000003/fa000000-0000-4000-8000-000000000001','55555555-5555-4555-8555-555555555555');
SELECT pg_temp.expect_error($q$INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('task-comment-files','dd000000-0000-4000-8000-000000000010/fa000000-0000-4000-8000-000000000099','55555555-5555-4555-8555-555555555555')$q$,'42501','row-level security');
SELECT pg_temp.expect_error($q$INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('attachments','dd000000-0000-4000-8000-000000000003/fa000000-0000-4000-8000-000000000001','55555555-5555-4555-8555-555555555555')$q$,'42501','row-level security');
SELECT pg_temp.expect_error($q$SELECT public.create_design_delivery_version('dd000000-0000-4000-8000-000000000003','fa000000-0000-4000-8000-000000000001','antes')$q$,'23514','arquivo de entrega');
SELECT pg_temp.expect_error($q$SELECT public.finalize_task_file('fa000000-0000-4000-8000-000000000001','application/pdf',5242880)$q$,'23514','não confere');
SELECT public.finalize_task_file('fa000000-0000-4000-8000-000000000001','image/png',5242880);
SELECT pg_temp.expect_error($q$SELECT public.finalize_task_file('fa000000-0000-4000-8000-000000000001','image/png',5242880)$q$,'23514','não confere');
SELECT public.create_design_delivery_version('dd000000-0000-4000-8000-000000000003','fa000000-0000-4000-8000-000000000001','Primeira versão');
SELECT public.submit_design_review('dd000000-0000-4000-8000-000000000003');
SELECT pg_temp.assert_true((SELECT status='review' FROM public.tasks WHERE id='dd000000-0000-4000-8000-000000000003'),'design submitted with current delivery');
-- Designer is not reviewer.
SELECT pg_temp.expect_error($q$SELECT public.decide_design_review('dd000000-0000-4000-8000-000000000003',(SELECT id FROM public.task_delivery_versions WHERE task_id='dd000000-0000-4000-8000-000000000003' AND is_current),'approved','Tudo certo')$q$,'42501','revisor');
RESET ROLE;
-- Outsider/partner/anon cannot read workflow metadata or objects.
SELECT set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
SET ROLE authenticated;
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.task_files) AND (SELECT count(*)=0 FROM storage.objects WHERE bucket_id='task-comment-files') AND (SELECT count(*)=0 FROM public.task_delivery_versions),'outsider sees no files/versions');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
SET ROLE authenticated;
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.task_files) AND (SELECT count(*)=0 FROM storage.objects WHERE bucket_id='task-comment-files'),'partner sees no files');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',false);
SET ROLE anon;
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM storage.objects WHERE bucket_id='task-comment-files'),'anon sees no files');
RESET ROLE;
-- Reviewer decisions: reason required, stale version rejected, approval bound to exact current version.
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
SET ROLE authenticated;
SELECT pg_temp.assert_true((SELECT count(*)=1 FROM public.task_files WHERE task_id='dd000000-0000-4000-8000-000000000003'),'reviewer reads task file');
SELECT pg_temp.expect_error($q$SELECT public.decide_design_review('dd000000-0000-4000-8000-000000000003',(SELECT id FROM public.task_delivery_versions WHERE task_id='dd000000-0000-4000-8000-000000000003' AND is_current),'approved','  ')$q$,'23514','Motivo');
SELECT pg_temp.expect_error($q$SELECT public.decide_design_review('dd000000-0000-4000-8000-000000000003','fa000000-0000-4000-8000-0000000000ff','approved','Ok')$q$,'40001','versão');
SELECT public.decide_design_review('dd000000-0000-4000-8000-000000000003',(SELECT id FROM public.task_delivery_versions WHERE task_id='dd000000-0000-4000-8000-000000000003' AND is_current),'changes_requested','Ajustar contraste');
SELECT pg_temp.assert_true((SELECT status='doing' AND design_approved_version_id IS NULL FROM public.tasks WHERE id='dd000000-0000-4000-8000-000000000003'),'changes requested returns to doing');
SELECT pg_temp.expect_error($q$SELECT public.decide_design_review('dd000000-0000-4000-8000-000000000003',(SELECT id FROM public.task_delivery_versions WHERE task_id='dd000000-0000-4000-8000-000000000003' AND is_current),'approved','De novo')$q$,'40001','Em revisão');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',false);
SET ROLE authenticated;
SELECT public.submit_design_review('dd000000-0000-4000-8000-000000000003');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
SET ROLE authenticated;
SELECT public.decide_design_review('dd000000-0000-4000-8000-000000000003',(SELECT id FROM public.task_delivery_versions WHERE task_id='dd000000-0000-4000-8000-000000000003' AND is_current),'approved','Aprovado para entrega');
SELECT pg_temp.assert_true((SELECT status='done' AND design_approved_by='22222222-2222-4222-8222-222222222222' AND design_approved_version_id=(SELECT id FROM public.task_delivery_versions WHERE task_id='dd000000-0000-4000-8000-000000000003' AND is_current) FROM public.tasks WHERE id='dd000000-0000-4000-8000-000000000003'),'approval linked to exact current version and DB actor');
SELECT pg_temp.assert_true((SELECT count(*)=4 AND bool_and(actor_profile_id IS NOT NULL) FROM public.task_review_events WHERE task_id='dd000000-0000-4000-8000-000000000003' AND action IN ('submitted','changes_requested','approved') ),'audit events persisted with actor');
SELECT pg_temp.expect_error($q$UPDATE public.task_review_events SET reason='forjado'$q$,'42501','permission denied');
RESET ROLE;
-- New version invalidates approval atomically and keeps history.
SELECT set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',false);
SET ROLE authenticated;
INSERT INTO public.task_files(id,task_id,purpose,storage_path,filename,mime_type,size_bytes) VALUES
('fa000000-0000-4000-8000-000000000002','dd000000-0000-4000-8000-000000000003','delivery','dd000000-0000-4000-8000-000000000003/fa000000-0000-4000-8000-000000000002','v2.pdf','application/pdf',100);
SELECT pg_temp.expect_error($q$SELECT public.finalize_task_file('fa000000-0000-4000-8000-000000000002','application/pdf',100)$q$,'23514','não confere');
INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('task-comment-files','dd000000-0000-4000-8000-000000000003/fa000000-0000-4000-8000-000000000002','55555555-5555-4555-8555-555555555555');
SELECT public.finalize_task_file('fa000000-0000-4000-8000-000000000002','application/pdf',100);
SELECT public.create_design_delivery_version('dd000000-0000-4000-8000-000000000003','fa000000-0000-4000-8000-000000000002','Segunda versão');
SELECT pg_temp.assert_true((SELECT count(*)=2 AND count(*) FILTER (WHERE is_current)=1 AND max(version_no)=2 FROM public.task_delivery_versions WHERE task_id='dd000000-0000-4000-8000-000000000003'),'versions preserved with single current');
SELECT pg_temp.assert_true((SELECT design_approved_version_id IS NULL AND status='doing' FROM public.tasks WHERE id='dd000000-0000-4000-8000-000000000003'),'new upload invalidates approval');
SELECT pg_temp.expect_error($q$SELECT public.create_design_delivery_version('dd000000-0000-4000-8000-000000000003','fa000000-0000-4000-8000-000000000002','reuse')$q$,'23514','arquivo de entrega');
SELECT pg_temp.expect_error($q$DELETE FROM public.task_delivery_versions$q$,'42501','permission denied');
-- Comment files: max 5, author/admin delete, comment cannot disappear before files are handled.
INSERT INTO public.task_comments(id,task_id,body) VALUES ('cc000000-0000-4000-8000-000000000001','dd000000-0000-4000-8000-000000000001','Com arquivos');
INSERT INTO public.task_files(id,task_id,comment_id,purpose,storage_path,filename,mime_type,size_bytes)
SELECT ('fb000000-0000-4000-8000-00000000000'||g)::uuid,'dd000000-0000-4000-8000-000000000001','cc000000-0000-4000-8000-000000000001','comment','dd000000-0000-4000-8000-000000000001/fb000000-0000-4000-8000-00000000000'||g,'f'||g||'.zip','application/zip',1 FROM generate_series(1,5) g;
SELECT pg_temp.expect_error($q$INSERT INTO public.task_files(id,task_id,comment_id,purpose,storage_path,filename,mime_type,size_bytes) VALUES ('fb000000-0000-4000-8000-000000000006','dd000000-0000-4000-8000-000000000001','cc000000-0000-4000-8000-000000000001','comment','dd000000-0000-4000-8000-000000000001/fb000000-0000-4000-8000-000000000006','x.gif','image/gif',1)$q$,'23514','5 arquivos');
INSERT INTO public.task_comments(id,task_id,body) VALUES ('cc000000-0000-4000-8000-000000000002','dd000000-0000-4000-8000-000000000001','Outro');
SELECT pg_temp.expect_error($q$INSERT INTO public.task_files(id,task_id,comment_id,purpose,storage_path,filename,mime_type,size_bytes) VALUES ('fb000000-0000-4000-8000-000000000007','dd000000-0000-4000-8000-000000000003','cc000000-0000-4000-8000-000000000002','comment','dd000000-0000-4000-8000-000000000003/fb000000-0000-4000-8000-000000000007','x.gif','image/gif',1)$q$,'42501','row-level security');
RESET ROLE;
SELECT pg_temp.expect_error($q$INSERT INTO public.task_files(id,task_id,comment_id,purpose,storage_path,filename,mime_type,size_bytes,uploaded_by) VALUES ('fb000000-0000-4000-8000-000000000008','dd000000-0000-4000-8000-000000000003','cc000000-0000-4000-8000-000000000002','comment','dd000000-0000-4000-8000-000000000003/fb000000-0000-4000-8000-000000000008','x.gif','image/gif',1,'55555555-5555-4555-8555-555555555555')$q$,'23503','task_files_comment');
SET ROLE authenticated;
SELECT pg_temp.expect_error($q$DELETE FROM public.task_comments WHERE id='cc000000-0000-4000-8000-000000000001'$q$,'23503','task_files_comment');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
SET ROLE authenticated;
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.task_files WHERE comment_id='cc000000-0000-4000-8000-000000000001'),'pending files hidden from other members');
DELETE FROM public.task_files WHERE comment_id='cc000000-0000-4000-8000-000000000001';
RESET ROLE;
SELECT pg_temp.assert_true((SELECT count(*)=5 FROM public.task_files WHERE comment_id='cc000000-0000-4000-8000-000000000001'),'non-author member cannot delete files');
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
SET ROLE authenticated;
DELETE FROM public.task_files WHERE comment_id='cc000000-0000-4000-8000-000000000001';
DELETE FROM public.task_comments WHERE id='cc000000-0000-4000-8000-000000000001';
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.task_comments WHERE id='cc000000-0000-4000-8000-000000000001'),'admin deletes files then comment');
RESET ROLE;
SELECT pg_temp.assert_true((SELECT public FROM storage.buckets WHERE id='task-comment-files')=false,'bucket private');
SELECT pg_temp.assert_true((SELECT count(*)=2 FROM public.task_assignees WHERE task_id='dd000000-0000-4000-8000-000000000001'),'existing assignees preserved');
SELECT pg_temp.assert_true(NOT has_function_privilege('anon','public.decide_design_review(uuid,uuid,text,text)','EXECUTE'),'anon cannot decide');
