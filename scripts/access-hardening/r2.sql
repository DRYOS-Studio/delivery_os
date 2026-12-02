-- Regressão rodada 2 (WARN1,2,3). Dados sintéticos.
\set ON_ERROR_STOP off
\pset tuples_only on
\pset format unaligned
INSERT INTO auth.users(id,email) VALUES
('11111111-1111-4111-8111-111111111111','admin@audit.invalid'),
('22222222-2222-4222-8222-222222222222','member-a@audit.invalid'),
('33333333-3333-4333-8333-333333333333','member-area-noop@audit.invalid'),
('44444444-4444-4444-8444-444444444444','partner@audit.invalid'),
('66666666-6666-4666-8666-666666666666','member-area-and-op@audit.invalid');
INSERT INTO public.profiles(id,role) VALUES
('11111111-1111-4111-8111-111111111111','admin'),
('22222222-2222-4222-8222-222222222222','member'),
('33333333-3333-4333-8333-333333333333','member'),
('44444444-4444-4444-8444-444444444444','partner'),
('66666666-6666-4666-8666-666666666666','member')
ON CONFLICT(id) DO UPDATE SET role=excluded.role;
INSERT INTO public.clients(id,name,slug) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','SYNTHETIC CLIENT A','synthetic-client-a');
INSERT INTO public.operations(id,client_id,product_line,name,status) VALUES
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','core','SYNTHETIC OP A','em_operacao');
INSERT INTO public.operation_members(profile_id,operation_id) VALUES
('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
('66666666-6666-4666-8666-666666666666','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
-- webhook SÓ na tabela financeira (sem client_tech_items)
INSERT INTO public.operation_financials(operation_id,notification_webhook_url) VALUES('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','https://example.invalid/ONLY-FINANCIAL');
INSERT INTO public.areas(id,name,slug) VALUES('dddddddd-dddd-4ddd-8ddd-dddddddddddd','SYNTHETIC AREA','synthetic-area');
INSERT INTO public.profile_areas(profile_id,area_id) VALUES
('33333333-3333-4333-8333-333333333333','dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
('44444444-4444-4444-8444-444444444444','dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
('66666666-6666-4666-8666-666666666666','dddddddd-dddd-4ddd-8ddd-dddddddddddd');
INSERT INTO public.area_operations(area_id,operation_id) VALUES('dddddddd-dddd-4ddd-8ddd-dddddddddddd','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
INSERT INTO public.tasks(id,operation_id,area_id,title,status) VALUES('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-8ddd-dddddddddddd','SYNTH TASK','todo');

\echo === WARN1 escrita de tasks (area task)
-- sem vínculo: INSERT deve ser negado
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='33333333-3333-4333-8333-333333333333';
SAVEPOINT s; INSERT INTO public.tasks(operation_id,area_id,title,status) VALUES('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-8ddd-dddddddddddd','INJECT-NOOP','todo');
ROLLBACK;
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='33333333-3333-4333-8333-333333333333';
WITH i AS (INSERT INTO public.tasks(operation_id,area_id,title,status) VALUES('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-8ddd-dddddddddddd','INJECT-NOOP','todo') RETURNING 1) SELECT 'CHECK W1_area_member_no_op_INSERT_denied ' || CASE WHEN count(*)=0 THEN 'PASS' ELSE 'FAIL(inserted)' END FROM i;
ROLLBACK;
-- partner: tentativa por função com captura de erro
CREATE OR REPLACE FUNCTION public.t_try_insert(p_sub text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_sub, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO public.tasks(operation_id,area_id,title,status) VALUES('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-8ddd-dddddddddddd','T-'||p_sub,'todo');
  RETURN 'inserted';
EXCEPTION WHEN OTHERS THEN RETURN 'denied';
END $$;
CREATE OR REPLACE FUNCTION public.t_try_update(p_sub text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_sub, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE public.tasks SET title='UPD-'||p_sub WHERE id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n>0 THEN 'updated' ELSE 'denied' END;
EXCEPTION WHEN OTHERS THEN RETURN 'denied';
END $$;
CREATE OR REPLACE FUNCTION public.t_try_delete(p_sub text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_sub, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  DELETE FROM public.tasks WHERE id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n>0 THEN 'deleted' ELSE 'denied' END;
EXCEPTION WHEN OTHERS THEN RETURN 'denied';
END $$;
BEGIN; SELECT 'CHECK W1_area_member_no_op_INSERT_denied(fn) ' || CASE WHEN public.t_try_insert('33333333-3333-4333-8333-333333333333')='denied' THEN 'PASS' ELSE 'FAIL' END; ROLLBACK;
BEGIN; SELECT 'CHECK W1_partner_stale_area_INSERT_denied ' || CASE WHEN public.t_try_insert('44444444-4444-4444-8444-444444444444')='denied' THEN 'PASS' ELSE 'FAIL' END; ROLLBACK;
BEGIN; SELECT 'CHECK W1_area_member_no_op_UPDATE_denied ' || CASE WHEN public.t_try_update('33333333-3333-4333-8333-333333333333')='denied' THEN 'PASS' ELSE 'FAIL' END; ROLLBACK;
BEGIN; SELECT 'CHECK W1_partner_UPDATE_denied ' || CASE WHEN public.t_try_update('44444444-4444-4444-8444-444444444444')='denied' THEN 'PASS' ELSE 'FAIL' END; ROLLBACK;
BEGIN; SELECT 'CHECK W1_area_member_no_op_DELETE_denied ' || CASE WHEN public.t_try_delete('33333333-3333-4333-8333-333333333333')='denied' THEN 'PASS' ELSE 'FAIL' END; ROLLBACK;
BEGIN; SELECT 'CHECK W1_partner_DELETE_denied ' || CASE WHEN public.t_try_delete('44444444-4444-4444-8444-444444444444')='denied' THEN 'PASS' ELSE 'FAIL' END; ROLLBACK;
-- controles positivos
BEGIN; SELECT 'CHECK W1_member_area_and_op_INSERT_ok(controle) ' || CASE WHEN public.t_try_insert('66666666-6666-4666-8666-666666666666')='inserted' THEN 'PASS' ELSE 'FAIL' END; ROLLBACK;
BEGIN; SELECT 'CHECK W1_member_area_and_op_UPDATE_ok(controle) ' || CASE WHEN public.t_try_update('66666666-6666-4666-8666-666666666666')='updated' THEN 'PASS' ELSE 'FAIL' END; ROLLBACK;
BEGIN; SELECT 'CHECK W1_admin_INSERT_ok(controle) ' || CASE WHEN public.t_try_insert('11111111-1111-4111-8111-111111111111')='inserted' THEN 'PASS' ELSE 'FAIL' END; ROLLBACK;
BEGIN; SELECT 'CHECK W1_admin_UPDATE_ok(controle) ' || CASE WHEN public.t_try_update('11111111-1111-4111-8111-111111111111')='updated' THEN 'PASS' ELSE 'FAIL' END; ROLLBACK;
BEGIN; SELECT 'CHECK W1_member_area_and_op_DELETE_ok(controle) ' || CASE WHEN public.t_try_delete('66666666-6666-4666-8666-666666666666')='deleted' THEN 'PASS' ELSE 'FAIL' END; ROLLBACK;

\echo === WARN2 fallback webhook
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='22222222-2222-4222-8222-222222222222';
SELECT 'CHECK W2_member_without_tech_item_gets_null ' || CASE WHEN public.resolve_operation_notification_webhook('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') IS NULL THEN 'PASS' ELSE 'FAIL' END;
ROLLBACK;
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='11111111-1111-4111-8111-111111111111';
SELECT 'CHECK W2_admin_gets_financial_url(controle) ' || CASE WHEN public.resolve_operation_notification_webhook('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')='https://example.invalid/ONLY-FINANCIAL' THEN 'PASS' ELSE 'FAIL' END;
ROLLBACK;
BEGIN; SET LOCAL ROLE service_role; SET LOCAL "request.jwt.claim.role"='service_role';
SELECT 'CHECK W2_service_role_gets_financial_url(controle) ' || CASE WHEN public.resolve_operation_notification_webhook('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')='https://example.invalid/ONLY-FINANCIAL' THEN 'PASS' ELSE 'FAIL' END;
ROLLBACK;
-- membro continua recebendo o item técnico da PRÓPRIA operação
INSERT INTO public.client_tech_items(client_id,operation_id,name,category,url) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','STACK A','n8n_webhook','https://example.invalid/TECH-A');
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='22222222-2222-4222-8222-222222222222';
SELECT 'CHECK W2_member_gets_own_tech_item(controle) ' || CASE WHEN public.resolve_operation_notification_webhook('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')='https://example.invalid/TECH-A' THEN 'PASS' ELSE 'FAIL' END;
ROLLBACK;

\echo === WARN3 classificador: chaves de custo/cobrança sob assunto legível ao membro
INSERT INTO public.activity_events(subject_type,subject_id,operation_id,client_id,action,field_key,old_value,new_value,metadata) VALUES
('operation','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','updated','amount','111.11','222.22','{}'),
('operation','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','updated','commission_percent','5','7','{}'),
('operation','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','updated','paid_amount','10','20','{}'),
('operation','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','updated','discount',NULL,'{"kind":"fixed","input":9,"amount":9}','{}'),
('operation','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','updated','monthly_value','1','2','{}'),
('operation','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','updated','charge_fields',NULL,'{"x":1}','{}'),
('operation','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','created',NULL,NULL,'{"label":"x","amount":999.01,"paid_amount":0,"commission_percent":3}','{}'),
('operation','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','created',NULL,NULL,'{"discount_amount":12.5}','{"monthly_value":50}'),
('operation','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','updated','name','"A"','"B"','{}');
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='22222222-2222-4222-8222-222222222222';
SELECT 'CHECK W3_member_sees_zero_cost_charge_events ' || CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events WHERE field_key IN ('amount','commission_percent','paid_amount','discount','monthly_value','charge_fields') OR new_value::text ~ '(amount|discount_amount)' OR metadata ? 'monthly_value') s;
SELECT 'CHECK W3_member_still_sees_name_event(controle) ' || CASE WHEN n=1 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events WHERE field_key='name') s;
ROLLBACK;
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='11111111-1111-4111-8111-111111111111';
SELECT 'CHECK W3_admin_sees_all_9(controle) ' || CASE WHEN n>=9 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events WHERE new_value IS NOT NULL OR field_key IS NOT NULL) s;
ROLLBACK;
