\set ON_ERROR_STOP on
INSERT INTO auth.users(id,email) VALUES
('11111111-1111-4111-8111-111111111111','admin@assignee.invalid'),
('22222222-2222-4222-8222-222222222222','member@assignee.invalid'),
('33333333-3333-4333-8333-333333333333','outsider@assignee.invalid'),
('44444444-4444-4444-8444-444444444444','partner@assignee.invalid');
INSERT INTO public.profiles(id,role) VALUES
('11111111-1111-4111-8111-111111111111','admin'),
('22222222-2222-4222-8222-222222222222','member'),
('33333333-3333-4333-8333-333333333333','member'),
('44444444-4444-4444-8444-444444444444','partner')
ON CONFLICT(id) DO UPDATE SET role=excluded.role;
INSERT INTO public.clients(id,name,slug) VALUES
('c0000000-0000-4000-8000-000000000001','Synthetic A','assignee-a'),
('c0000000-0000-4000-8000-000000000002','Synthetic B','assignee-b');
INSERT INTO public.operations(id,client_id,product_line,name,status) VALUES
('0b000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','core','Synthetic A','em_operacao'),
('0b000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000002','core','Synthetic B','em_operacao');
INSERT INTO public.operation_members(profile_id,operation_id) VALUES
('22222222-2222-4222-8222-222222222222','0b000000-0000-4000-8000-000000000001');
INSERT INTO public.persons(id,name,kind,specialty,external_role,client_id) VALUES
('ee000000-0000-4000-8000-000000000001','External A','external',NULL,'CEO','c0000000-0000-4000-8000-000000000001'),
('ee000000-0000-4000-8000-000000000002','External B','external',NULL,'CEO','c0000000-0000-4000-8000-000000000002'),
('aa000000-0000-4000-8000-000000000001','Internal','internal','Engineering',NULL,NULL);
UPDATE public.profiles SET person_id='aa000000-0000-4000-8000-000000000001' WHERE id='22222222-2222-4222-8222-222222222222';
INSERT INTO public.person_external_contacts(person_id,email) VALUES
('ee000000-0000-4000-8000-000000000001','private@assignee.invalid');
INSERT INTO public.frentes(id,operation_id,name,cycle_type,domain,actionable_status) VALUES
('ff000000-0000-4000-8000-000000000001','0b000000-0000-4000-8000-000000000001','Synthetic','c','infra','Aguardando revisão do responsável');
INSERT INTO public.tasks(id,operation_id,frente_id,title) VALUES
('dd000000-0000-4000-8000-000000000001','0b000000-0000-4000-8000-000000000001','ff000000-0000-4000-8000-000000000001','Synthetic delivery');
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
SET ROLE authenticated;
INSERT INTO public.task_assignees(task_id,person_id) VALUES
('dd000000-0000-4000-8000-000000000001','aa000000-0000-4000-8000-000000000001');
\echo PASS internal baseline
INSERT INTO public.task_assignees(task_id,person_id) VALUES
('dd000000-0000-4000-8000-000000000001','ee000000-0000-4000-8000-000000000001');
\echo PASS same-client external assignment
RESET ROLE;

CREATE FUNCTION pg_temp.assert_true(value boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT FAIL: %', label; END IF;
  RAISE NOTICE 'PASS %', label;
END $$;
CREATE FUNCTION pg_temp.expect_error(statement text, expected_state text, reason text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE actual_state text; actual_message text;
BEGIN
  BEGIN
    EXECUTE statement;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS actual_state = RETURNED_SQLSTATE, actual_message = MESSAGE_TEXT;
  END;
  IF actual_state IS DISTINCT FROM expected_state OR position(reason IN coalesce(actual_message,'')) = 0 THEN
    RAISE EXCEPTION 'ASSERT FAIL: expected % / %, got % / %', expected_state, reason, actual_state, actual_message;
  END IF;
  RAISE NOTICE 'PASS rejected % / %', actual_state, actual_message;
END $$;
GRANT EXECUTE ON FUNCTION pg_temp.assert_true(boolean,text), pg_temp.expect_error(text,text,text) TO authenticated;
INSERT INTO public.areas(id,slug,name) VALUES ('ab000000-0000-4000-8000-000000000001','assignee-lab','Assignee lab');
INSERT INTO public.profile_areas(profile_id,area_id) VALUES
('22222222-2222-4222-8222-222222222222','ab000000-0000-4000-8000-000000000001');
INSERT INTO public.area_operations(area_id,operation_id) VALUES
('ab000000-0000-4000-8000-000000000001','0b000000-0000-4000-8000-000000000001');
INSERT INTO public.operation_members(profile_id,operation_id) VALUES
('44444444-4444-4444-8444-444444444444','0b000000-0000-4000-8000-000000000001');

SET ROLE authenticated;
-- Membro cria tarefa de área e atribui interno + externo.
INSERT INTO public.tasks(id,operation_id,area_id,title) VALUES
('dd000000-0000-4000-8000-000000000002','0b000000-0000-4000-8000-000000000001','ab000000-0000-4000-8000-000000000001','Synthetic area');
SELECT public.replace_task_assignees('dd000000-0000-4000-8000-000000000002',
ARRAY['aa000000-0000-4000-8000-000000000001','ee000000-0000-4000-8000-000000000001','ee000000-0000-4000-8000-000000000001']::uuid[]);
SELECT pg_temp.assert_true((SELECT count(*) = 2 FROM public.task_assignees WHERE task_id='dd000000-0000-4000-8000-000000000002'),'area member + internal + external + dedup');
SELECT public.replace_task_assignees('dd000000-0000-4000-8000-000000000001',ARRAY['aa000000-0000-4000-8000-000000000001','ee000000-0000-4000-8000-000000000001']::uuid[]);
SELECT pg_temp.assert_true((SELECT count(*) = 2 FROM public.task_assignees WHERE task_id='dd000000-0000-4000-8000-000000000001'),'delivery replacement');
SELECT pg_temp.expect_error($q$SELECT public.replace_task_assignees('dd000000-0000-4000-8000-000000000001',ARRAY['ee000000-0000-4000-8000-000000000002']::uuid[])$q$,'23514','mesmo cliente');
SELECT pg_temp.assert_true((SELECT count(*) = 2 FROM public.task_assignees WHERE task_id='dd000000-0000-4000-8000-000000000001'),'failed replacement keeps both current assignees');
SELECT pg_temp.expect_error($q$SELECT public.replace_task_assignees('dd000000-0000-4000-8000-000000000001',ARRAY[NULL]::uuid[])$q$,'23514','Responsável inválido');
SELECT pg_temp.expect_error($q$SELECT public.replace_task_assignees('dd000000-0000-4000-8000-000000000001',NULL)$q$,'22004','lista de responsáveis');
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.person_external_contacts),'member cannot read external contact');
SELECT pg_temp.assert_true((SELECT count(*)=1 FROM public.persons WHERE id='ee000000-0000-4000-8000-000000000001' AND kind='external' AND email IS NULL),'external name/kind visible without email');
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.persons WHERE id='ee000000-0000-4000-8000-000000000002'),'cross-client person hidden');
-- Admin também não pode atribuir externo de outro cliente.
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
SELECT pg_temp.expect_error($q$INSERT INTO public.task_assignees(task_id,person_id) VALUES ('dd000000-0000-4000-8000-000000000001','ee000000-0000-4000-8000-000000000002')$q$,'23514','mesmo cliente');
SELECT pg_temp.expect_error($q$SELECT public.replace_task_assignees('dd000000-0000-4000-8000-000000000002',ARRAY['ee000000-0000-4000-8000-000000000002']::uuid[])$q$,'23514','mesmo cliente');
SELECT public.replace_task_assignees('dd000000-0000-4000-8000-000000000002',ARRAY['ee000000-0000-4000-8000-000000000001']::uuid[]);
SELECT pg_temp.assert_true((SELECT count(*)=1 FROM public.person_external_contacts),'admin retains contact access');
SELECT public.replace_task_assignees('dd000000-0000-4000-8000-000000000002',ARRAY[]::uuid[]);
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.task_assignees WHERE task_id='dd000000-0000-4000-8000-000000000002'),'empty array clears assignees');
-- Outro membro sem acesso não pode ler ou escrever.
SELECT set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.tasks),'outsider cannot read tasks');
SELECT pg_temp.expect_error($q$SELECT public.replace_task_assignees('dd000000-0000-4000-8000-000000000001',ARRAY[]::uuid[])$q$,'42501','Sem permissão');
-- Parceiro com membership acidental continua fora do app.
SELECT set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
SELECT pg_temp.assert_true(NOT public.can_see_operation('0b000000-0000-4000-8000-000000000001'),'partner cannot see operation even with membership');
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.tasks),'partner cannot read tasks');
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.persons),'partner cannot read persons');
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.person_external_contacts),'partner cannot read external contacts');
SELECT pg_temp.expect_error($q$SELECT public.replace_task_assignees('dd000000-0000-4000-8000-000000000001',ARRAY[]::uuid[])$q$,'42501','Sem permissão');
RESET ROLE;
-- Falha APÓS delete: a própria transação deve restaurar todos os vínculos.
CREATE FUNCTION pg_temp.reject_assignee() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'synthetic insert failure'; END $$;
GRANT EXECUTE ON FUNCTION pg_temp.reject_assignee() TO authenticated;
CREATE TRIGGER z_lab_reject BEFORE INSERT ON public.task_assignees FOR EACH ROW EXECUTE FUNCTION pg_temp.reject_assignee();
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
SET ROLE authenticated;
SELECT pg_temp.expect_error($q$SELECT public.replace_task_assignees('dd000000-0000-4000-8000-000000000001',ARRAY['ee000000-0000-4000-8000-000000000001']::uuid[])$q$,'P0001','synthetic insert failure');
SELECT pg_temp.assert_true((SELECT count(*)=2 FROM public.task_assignees WHERE task_id='dd000000-0000-4000-8000-000000000001'),'insert failure rolls back deletion');
RESET ROLE;
DROP TRIGGER z_lab_reject ON public.task_assignees;
SELECT pg_temp.assert_true(NOT (SELECT prosecdef FROM pg_proc WHERE oid='public.replace_task_assignees(uuid,uuid[])'::regprocedure),'RPC is SECURITY INVOKER');
SELECT pg_temp.assert_true(NOT has_function_privilege('anon','public.replace_task_assignees(uuid,uuid[])','EXECUTE'),'anon cannot call RPC');
