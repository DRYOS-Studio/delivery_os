-- Regressão A3+A4+A5. Dados sintéticos. Saída: "CHECK <nome> PASS|FAIL"
\set ON_ERROR_STOP off
\pset tuples_only on
\pset format unaligned
INSERT INTO auth.users(id,email) VALUES
('11111111-1111-4111-8111-111111111111','admin@audit.invalid'),
('22222222-2222-4222-8222-222222222222','member-a@audit.invalid'),
('33333333-3333-4333-8333-333333333333','member-area-noop@audit.invalid'),
('44444444-4444-4444-8444-444444444444','partner@audit.invalid'),
('55555555-5555-4555-8555-555555555555','member-nolink@audit.invalid'),
('66666666-6666-4666-8666-666666666666','member-area-and-op@audit.invalid');
INSERT INTO public.profiles(id,role) VALUES
('11111111-1111-4111-8111-111111111111','admin'),
('22222222-2222-4222-8222-222222222222','member'),
('33333333-3333-4333-8333-333333333333','member'),
('44444444-4444-4444-8444-444444444444','partner'),
('55555555-5555-4555-8555-555555555555','member'),
('66666666-6666-4666-8666-666666666666','member')
ON CONFLICT(id) DO UPDATE SET role=excluded.role;
INSERT INTO public.clients(id,name,slug) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','SYNTHETIC CLIENT A','synthetic-client-a');
INSERT INTO public.operations(id,client_id,product_line,name,status) VALUES
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','core','SYNTHETIC OP A','em_operacao'),
('cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','core','SYNTHETIC HIDDEN OP B','em_operacao');
INSERT INTO public.operation_members(profile_id,operation_id) VALUES
('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
('66666666-6666-4666-8666-666666666666','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
INSERT INTO public.client_tech_items(client_id,operation_id,name,category,url) VALUES
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','STACK OP A','n8n_webhook','https://example.invalid/OP-A-WEBHOOK'),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc','STACK OP B','n8n_webhook','https://example.invalid/OP-B-WEBHOOK'),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',NULL,'STACK GENERICO CLIENTE','other','https://example.invalid/GENERIC');
INSERT INTO public.areas(id,name,slug) VALUES('dddddddd-dddd-4ddd-8ddd-dddddddddddd','SYNTHETIC AREA','synthetic-area');
INSERT INTO public.profile_areas(profile_id,area_id) VALUES
('33333333-3333-4333-8333-333333333333','dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
('44444444-4444-4444-8444-444444444444','dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
('66666666-6666-4666-8666-666666666666','dddddddd-dddd-4ddd-8ddd-dddddddddddd');
INSERT INTO public.area_operations(area_id,operation_id) VALUES('dddddddd-dddd-4ddd-8ddd-dddddddddddd','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
INSERT INTO public.tasks(id,operation_id,area_id,title,description,status) VALUES('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-8ddd-dddddddddddd','SYNTHETIC AREA TASK','SYNTHETIC PRIVATE DESCRIPTION','todo');

\echo === A3 resolve_operation_notification_webhook
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='55555555-5555-4555-8555-555555555555';
SELECT 'CHECK A3_nolink_member_gets_null ' || CASE WHEN public.resolve_operation_notification_webhook('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') IS NULL THEN 'PASS' ELSE 'FAIL' END;
ROLLBACK;
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='44444444-4444-4444-8444-444444444444';
SELECT 'CHECK A3_partner_gets_null ' || CASE WHEN public.resolve_operation_notification_webhook('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') IS NULL THEN 'PASS' ELSE 'FAIL' END;
ROLLBACK;
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='22222222-2222-4222-8222-222222222222';
SELECT 'CHECK A3_member_of_A_gets_A(controle) ' || CASE WHEN public.resolve_operation_notification_webhook('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')='https://example.invalid/OP-A-WEBHOOK' THEN 'PASS' ELSE 'FAIL' END;
SELECT 'CHECK A3_member_of_A_gets_null_for_B ' || CASE WHEN public.resolve_operation_notification_webhook('cccccccc-cccc-4ccc-8ccc-cccccccccccc') IS NULL THEN 'PASS' ELSE 'FAIL' END;
ROLLBACK;
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='11111111-1111-4111-8111-111111111111';
SELECT 'CHECK A3_admin_gets_B(controle) ' || CASE WHEN public.resolve_operation_notification_webhook('cccccccc-cccc-4ccc-8ccc-cccccccccccc')='https://example.invalid/OP-B-WEBHOOK' THEN 'PASS' ELSE 'FAIL' END;
ROLLBACK;
BEGIN; SET LOCAL ROLE service_role; SET LOCAL "request.jwt.claim.role"='service_role';
SELECT 'CHECK A3_service_role_gets_B(controle,cron) ' || CASE WHEN public.resolve_operation_notification_webhook('cccccccc-cccc-4ccc-8ccc-cccccccccccc')='https://example.invalid/OP-B-WEBHOOK' THEN 'PASS' ELSE 'FAIL' END;
ROLLBACK;
BEGIN; SET LOCAL ROLE anon;
SELECT 'CHECK A3_anon_denied ' || CASE WHEN has_function_privilege('anon','public.resolve_operation_notification_webhook(uuid)','EXECUTE') THEN 'FAIL' ELSE 'PASS' END;
ROLLBACK;

\echo === A4 client_tech_items escopo por operation_id
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='22222222-2222-4222-8222-222222222222';
SELECT 'CHECK A4_member_A_sees_zero_opB_items ' || CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.client_tech_items WHERE operation_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc') s;
SELECT 'CHECK A4_member_A_no_opB_webhook_text ' || CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.client_tech_items t WHERE to_jsonb(t)::text LIKE '%OP-B-WEBHOOK%') s;
SELECT 'CHECK A4_member_A_sees_opA_item(controle) ' || CASE WHEN n=1 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.client_tech_items WHERE operation_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') s;
SELECT 'CHECK A4_member_A_sees_generic_client_item(controle) ' || CASE WHEN n=1 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.client_tech_items WHERE operation_id IS NULL) s;
ROLLBACK;
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='11111111-1111-4111-8111-111111111111';
SELECT 'CHECK A4_admin_sees_all_3(controle) ' || CASE WHEN n=3 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.client_tech_items) s;
ROLLBACK;

\echo === A5 tasks_scoped_select
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='33333333-3333-4333-8333-333333333333';
SELECT 'CHECK A5_area_member_without_op_cannot_select_task ' || CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.tasks WHERE id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee') s;
SELECT 'CHECK A5_can_see_task_still_false ' || CASE WHEN public.can_see_task('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee') THEN 'FAIL' ELSE 'PASS' END;
ROLLBACK;
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='44444444-4444-4444-8444-444444444444';
SELECT 'CHECK A5_partner_stale_area_grant_cannot_select_task ' || CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.tasks WHERE id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee') s;
ROLLBACK;
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='66666666-6666-4666-8666-666666666666';
SELECT 'CHECK A5_member_in_area_and_op_sees_task(controle) ' || CASE WHEN n=1 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.tasks WHERE id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee') s;
ROLLBACK;
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='11111111-1111-4111-8111-111111111111';
SELECT 'CHECK A5_admin_sees_task(controle) ' || CASE WHEN n=1 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.tasks WHERE id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee') s;
ROLLBACK;
