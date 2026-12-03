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
SELECT pg_temp.assert_true((SELECT task_kind='general' FROM public.tasks WHERE id='dd000000-0000-4000-8000-000000000001'),'existing task remains general');
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
SET ROLE authenticated;
INSERT INTO public.tasks(id,operation_id,frente_id,title,task_kind,design_briefing,design_copy,design_format,design_dimensions,design_quantity,design_reviewer_id)
VALUES ('dd000000-0000-4000-8000-000000000003','0b000000-0000-4000-8000-000000000001','ff000000-0000-4000-8000-000000000001','Design sintético','design','Briefing aprovado','Copy aprovada','Carrossel','1080x1350',3,'22222222-2222-4222-8222-222222222222');
SELECT pg_temp.assert_true((SELECT task_kind='design' AND design_quantity=3 FROM public.tasks WHERE id='dd000000-0000-4000-8000-000000000003'),'design typed insert');
SELECT pg_temp.expect_error($q$UPDATE public.tasks SET design_reviewer_id='33333333-3333-4333-8333-333333333333' WHERE id='dd000000-0000-4000-8000-000000000003'$q$,'23514','Revisor');
SELECT pg_temp.expect_error($q$UPDATE public.tasks SET design_reviewer_id='44444444-4444-4444-8444-444444444444' WHERE id='dd000000-0000-4000-8000-000000000003'$q$,'23514','Revisor');
SELECT pg_temp.expect_error($q$UPDATE public.tasks SET design_quantity=0 WHERE id='dd000000-0000-4000-8000-000000000003'$q$,'23514','check_tasks_design');
SELECT pg_temp.expect_error($q$UPDATE public.tasks SET design_briefing=NULL WHERE id='dd000000-0000-4000-8000-000000000003'$q$,'23514','check_tasks_design');
SELECT pg_temp.assert_true((SELECT count(*)=2 FROM public.list_design_reviewers('0b000000-0000-4000-8000-000000000001',NULL)),'only admin/member with actual access available as reviewer');
INSERT INTO public.tasks(id,operation_id,area_id,title,task_kind,design_briefing,design_copy,design_format,design_dimensions,design_quantity,design_reviewer_id)
VALUES ('dd000000-0000-4000-8000-000000000004','0b000000-0000-4000-8000-000000000001','ab000000-0000-4000-8000-000000000001','Design de área','design','Briefing','Copy','Banner','1080x1080',1,'22222222-2222-4222-8222-222222222222');
SELECT pg_temp.assert_true((SELECT count(*)=1 FROM public.tasks WHERE id='dd000000-0000-4000-8000-000000000004'),'area design preserved');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
SET ROLE authenticated;
SELECT pg_temp.expect_error($q$SELECT * FROM public.list_design_reviewers('0b000000-0000-4000-8000-000000000001',NULL)$q$,'42501','Sem permissão');
RESET ROLE;
