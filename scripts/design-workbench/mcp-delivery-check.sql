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
-- Direct API-role UPDATE regression: same privilege/RLS path used by REST PATCH.
-- Roll back fixtures/policies so the existing workflow probes remain unchanged.
BEGIN;
INSERT INTO public.tasks(id,operation_id,frente_id,title,status)
VALUES ('dd000000-0000-4000-8000-000000000091','0b000000-0000-4000-8000-000000000001','ff000000-0000-4000-8000-000000000001','General done','done'),
       ('dd000000-0000-4000-8000-000000000092','0b000000-0000-4000-8000-000000000001','ff000000-0000-4000-8000-000000000001','General review','review');
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_error($q$UPDATE public.tasks SET task_kind='design',design_briefing='B',design_copy='C',design_format='Post',design_dimensions='1x1',design_quantity=1,design_reviewer_id='22222222-2222-4222-8222-222222222222' WHERE id='dd000000-0000-4000-8000-000000000091'$q$,'42501','status inicial');
SELECT pg_temp.expect_error($q$UPDATE public.tasks SET task_kind='design',design_briefing='B',design_copy='C',design_format='Post',design_dimensions='1x1',design_quantity=1,design_reviewer_id='22222222-2222-4222-8222-222222222222' WHERE id='dd000000-0000-4000-8000-000000000092'$q$,'42501','status inicial');
UPDATE public.tasks SET title='Still General' WHERE id IN ('dd000000-0000-4000-8000-000000000091','dd000000-0000-4000-8000-000000000092');
SELECT pg_temp.assert_true((SELECT count(*)=2 FROM public.tasks WHERE id IN ('dd000000-0000-4000-8000-000000000091','dd000000-0000-4000-8000-000000000092') AND task_kind='general' AND status IN ('review','done')),'General legacy statuses unaffected by ordinary edits');
UPDATE public.tasks SET task_kind='design',status='todo',design_briefing='B',design_copy='C',design_format='Post',design_dimensions='1x1',design_quantity=1,design_reviewer_id='22222222-2222-4222-8222-222222222222' WHERE id='dd000000-0000-4000-8000-000000000092';
UPDATE public.tasks SET task_kind='design',status='doing',design_briefing='B',design_copy='C',design_format='Post',design_dimensions='1x1',design_quantity=1,design_reviewer_id='22222222-2222-4222-8222-222222222222' WHERE id='dd000000-0000-4000-8000-000000000091';
SELECT pg_temp.assert_true((SELECT count(*)=2 FROM public.tasks WHERE id IN ('dd000000-0000-4000-8000-000000000091','dd000000-0000-4000-8000-000000000092') AND task_kind='design' AND status IN ('todo','doing') AND design_approved_version_id IS NULL AND design_approved_by IS NULL AND design_approved_at IS NULL),'explicit initial conversion cannot forge approval');
UPDATE public.tasks SET task_kind='general',design_briefing=NULL,design_copy=NULL,design_format=NULL,design_dimensions=NULL,design_quantity=NULL,design_reviewer_id=NULL WHERE id='dd000000-0000-4000-8000-000000000091';
SELECT pg_temp.assert_true((SELECT task_kind='general' FROM public.tasks WHERE id='dd000000-0000-4000-8000-000000000091'),'Design without versions can revert to General');
RESET ROLE;
-- Exercise the same invoker trigger as anon even though public.tasks RLS already
-- denies anon access. The probe has no public policies/grants and is rolled back.
CREATE TEMP TABLE design_conversion_anon_probe AS SELECT * FROM public.tasks WHERE id IN ('dd000000-0000-4000-8000-000000000091','dd000000-0000-4000-8000-000000000092');
UPDATE design_conversion_anon_probe SET task_kind='general',status=CASE WHEN id='dd000000-0000-4000-8000-000000000091' THEN 'done'::public.task_status ELSE 'review'::public.task_status END;
CREATE TRIGGER guard_design_workflow BEFORE UPDATE ON design_conversion_anon_probe FOR EACH ROW EXECUTE FUNCTION public.guard_design_workflow();
GRANT SELECT,UPDATE ON design_conversion_anon_probe TO anon;
SET LOCAL ROLE anon;
SELECT pg_temp.expect_error($q$UPDATE design_conversion_anon_probe SET task_kind='design' WHERE status='done'$q$,'42501','status inicial');
SELECT pg_temp.expect_error($q$UPDATE design_conversion_anon_probe SET task_kind='design' WHERE status='review'$q$,'42501','status inicial');
RESET ROLE;
ROLLBACK;
SELECT set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',false);
SET ROLE authenticated;
SELECT public.submit_design_review('dd000000-0000-4000-8000-000000000003');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
SET ROLE authenticated;
SELECT public.decide_design_review('dd000000-0000-4000-8000-000000000003',(SELECT id FROM public.task_delivery_versions WHERE task_id='dd000000-0000-4000-8000-000000000003' AND is_current),'approved','Aprovado no teste');
SELECT pg_temp.assert_true((SELECT task_snapshot->>'status'='done' AND task_snapshot->>'design_approved_version_id'=review->>'approved_version_id' AND task_snapshot->>'design_approved_by'=review->>'approved_by' AND task_snapshot->>'id'=task_id::text AND task_snapshot->>'task_kind'='design' AND NOT task_snapshot ? 'source_meeting_id' FROM public.get_design_delivery_summaries(ARRAY['dd000000-0000-4000-8000-000000000003']::uuid[])),'approved task and review share SQL snapshot with public column whitelist');
SELECT pg_temp.assert_true((SELECT review->>'state'='approved' FROM public.get_design_delivery_summaries(ARRAY['dd000000-0000-4000-8000-000000000003']::uuid[])),'summary approved current file');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',false);
SET ROLE authenticated;
SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003','https://example.invalid/v3','Arte final por link','Terceira versão');
SELECT pg_temp.assert_true((SELECT status='doing' AND design_approved_version_id IS NULL AND design_approved_by IS NULL AND design_approved_at IS NULL FROM public.tasks WHERE id='dd000000-0000-4000-8000-000000000003'),'link invalidates all approval columns atomically');
SELECT pg_temp.assert_true((SELECT task_snapshot->>'status'='doing' AND task_snapshot->>'design_approved_version_id' IS NULL AND task_snapshot->>'design_approved_by' IS NULL AND task_snapshot->>'design_approved_at' IS NULL AND review->>'state'='pending' AND current_delivery_version->>'version_no'='3' FROM public.get_design_delivery_summaries(ARRAY['dd000000-0000-4000-8000-000000000003']::uuid[])),'new version task snapshot agrees with pending review and cleared approval');
SELECT pg_temp.assert_true((SELECT count(*)=3 AND count(*) FILTER (WHERE is_current)=1 AND max(version_no)=3 FROM public.task_delivery_versions WHERE task_id='dd000000-0000-4000-8000-000000000003'),'file and link share immutable history');
SELECT pg_temp.assert_true((SELECT file_id IS NULL AND delivery_url='https://example.invalid/v3' AND delivery_description='Arte final por link' AND created_by=auth.uid() FROM public.task_delivery_versions WHERE task_id='dd000000-0000-4000-8000-000000000003' AND is_current),'link payload and authoritative actor');
SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003',NULL,'Descrição sem link',NULL);
SELECT pg_temp.assert_true((SELECT review->>'state'='pending' AND current_delivery_version->>'delivery_description'='Descrição sem link' FROM public.get_design_delivery_summaries(ARRAY['dd000000-0000-4000-8000-000000000003']::uuid[])),'summary current payload and pending state');
SELECT public.submit_design_review('dd000000-0000-4000-8000-000000000003');
SELECT pg_temp.assert_true((SELECT review->>'state'='in_review' FROM public.get_design_delivery_summaries(ARRAY['dd000000-0000-4000-8000-000000000003']::uuid[])),'summary in review');
SELECT pg_temp.assert_true((SELECT version_no=4 AND delivery_url IS NULL AND delivery_description='Descrição sem link' FROM public.task_delivery_versions WHERE task_id='dd000000-0000-4000-8000-000000000003' AND is_current),'description-only supported');
SELECT pg_temp.assert_true((SELECT count(*)=2 FROM public.task_review_events WHERE task_id='dd000000-0000-4000-8000-000000000003' AND action='version_added' AND actor_profile_id=auth.uid() AND version_id IN (SELECT id FROM public.task_delivery_versions WHERE delivery_description IS NOT NULL)),'events audit both new versions');
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003',NULL,NULL,NULL)$q$,'23514','Entrega inválida');
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003','',NULL,NULL)$q$,'23514','Entrega inválida');
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003','   ',NULL,NULL)$q$,'23514','Entrega inválida');
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003','javascript:alert(1)',NULL,NULL)$q$,'23514','Entrega inválida');
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003','data:text/plain,x',NULL,NULL)$q$,'23514','Entrega inválida');
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003','https://example.invalid/a b',NULL,NULL)$q$,'23514','Entrega inválida');
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003',NULL,'   ',NULL)$q$,'23514','Entrega inválida');
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003',NULL,repeat('x',5001),NULL)$q$,'23514','Entrega inválida');
SELECT pg_temp.expect_error($q$UPDATE public.task_delivery_versions SET delivery_description='forjado'$q$,'42501','permission denied');
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000001',NULL,'Geral',NULL)$q$,'23514','design');
SELECT pg_temp.assert_true((SELECT task_kind='general' AND status='review' FROM public.tasks WHERE id='dd000000-0000-4000-8000-000000000001'),'general unchanged');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
SET ROLE authenticated;
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.get_design_delivery_summaries(ARRAY['dd000000-0000-4000-8000-000000000003']::uuid[])),'summary respects RLS outsider');
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003',NULL,'Negado',NULL)$q$,'42501','Sem permissão');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
SET ROLE authenticated;
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003',NULL,'Negado',NULL)$q$,'42501','Sem permissão');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',false);
SET ROLE authenticated;
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003',NULL,'Negado',NULL)$q$,'42501','Sem permissão');
RESET ROLE;
SELECT pg_temp.assert_true(NOT has_function_privilege('anon','public.register_design_delivery_version(uuid,text,text,text)','EXECUTE'),'anon no execute');
SELECT pg_temp.assert_true(NOT has_function_privilege('anon','public.get_design_delivery_summaries(uuid[])','EXECUTE'),'anon no summaries');
-- External person linked to a member profile with membership is still NOT internal.
INSERT INTO auth.users(id,email) VALUES ('66666666-6666-4666-8666-666666666666','external-profile@assignee.invalid');
UPDATE public.profiles SET person_id='ee000000-0000-4000-8000-000000000001' WHERE id='66666666-6666-4666-8666-666666666666';
INSERT INTO public.operation_members(profile_id,operation_id) VALUES ('66666666-6666-4666-8666-666666666666','0b000000-0000-4000-8000-000000000001');
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
SET ROLE authenticated;
SELECT pg_temp.expect_error($q$UPDATE public.tasks SET design_reviewer_id='66666666-6666-4666-8666-666666666666' WHERE id='dd000000-0000-4000-8000-000000000003'$q$,'23514','Revisor inválido');
UPDATE public.tasks SET design_copy='Copy editada MCP',design_quantity=4 WHERE id='dd000000-0000-4000-8000-000000000003';
SELECT pg_temp.assert_true((SELECT design_copy='Copy editada MCP' AND design_quantity=4 AND design_briefing='Briefing aprovado' FROM public.tasks WHERE id='dd000000-0000-4000-8000-000000000003'),'partial Design edit preserves briefing');
SELECT pg_temp.assert_true((SELECT review->>'state'='not_submitted' FROM public.get_design_delivery_summaries(ARRAY['dd000000-0000-4000-8000-000000000004']::uuid[])),'unsubmitted area Design state');
SELECT pg_temp.expect_error($q$SELECT public.get_design_delivery_summaries(array_fill('dd000000-0000-4000-8000-000000000003'::uuid,ARRAY[51]))$q$,'22023','50 tarefas');
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version(NULL,NULL,'Sem task',NULL)$q$,'42501','Sem permissão');
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003',NULL,'x',repeat('x',2001))$q$,'23514','Nota');
SELECT public.decide_design_review('dd000000-0000-4000-8000-000000000003',(SELECT id FROM public.task_delivery_versions WHERE task_id='dd000000-0000-4000-8000-000000000003' AND is_current),'changes_requested','Ajustar descrição');
SELECT pg_temp.assert_true((SELECT review->>'state'='changes_requested' FROM public.get_design_delivery_summaries(ARRAY['dd000000-0000-4000-8000-000000000003']::uuid[])),'summary changes requested');
SELECT public.submit_design_review('dd000000-0000-4000-8000-000000000003');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','66666666-6666-4666-8666-666666666666',false);
SET ROLE authenticated;
SELECT pg_temp.expect_error($q$SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003',NULL,'Externo',NULL)$q$,'42501','Sem permissão');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
SET ROLE authenticated;
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.get_design_delivery_summaries(ARRAY['dd000000-0000-4000-8000-000000000003']::uuid[])),'partner zero summary even accidental membership');
RESET ROLE;
