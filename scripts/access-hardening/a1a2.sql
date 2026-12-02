-- Regressão A1+A2 (activity_events). Dados 100% sintéticos. Saída: linhas "CHECK <nome> <PASS|FAIL> ..."
\set ON_ERROR_STOP off
\pset tuples_only on
\pset format unaligned

INSERT INTO auth.users(id,email) VALUES
('11111111-1111-4111-8111-111111111111','admin@audit.invalid'),
('22222222-2222-4222-8222-222222222222','member-a@audit.invalid'),
('33333333-3333-4333-8333-333333333333','member-nolink@audit.invalid'),
('44444444-4444-4444-8444-444444444444','partner@audit.invalid');
INSERT INTO public.profiles(id,role) VALUES
('11111111-1111-4111-8111-111111111111','admin'),
('22222222-2222-4222-8222-222222222222','member'),
('33333333-3333-4333-8333-333333333333','member'),
('44444444-4444-4444-8444-444444444444','partner')
ON CONFLICT(id) DO UPDATE SET role=excluded.role;
INSERT INTO public.clients(id,name,slug) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','SYNTHETIC CLIENT A','synthetic-client-a');
INSERT INTO public.operations(id,client_id,product_line,name,status) VALUES
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','core','SYNTHETIC OP A','em_operacao');
INSERT INTO public.operation_members(profile_id,operation_id) VALUES('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

-- Eventos LEGADOS (linhas já gravadas antes do fix; inseridos direto, como se viessem de triggers antigas)
INSERT INTO public.activity_events(subject_type,subject_id,operation_id,client_id,action,field_key,old_value,new_value,metadata) VALUES
('operation','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','updated','monthly_recurring_revenue','1111.11','2222.22','{}'),
('operation','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','created',NULL,NULL,'{"name":"SYNTHETIC OP A","monthly_recurring_revenue":3333.33,"notification_webhook_url":"https://example.invalid/LEGACY-AGG"}','{}'),
('operation','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','updated','x_meta',NULL,'"ok"','{"tax_rate_pct":7.77}'),
('client','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',NULL,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','updated','cnpj','"LEGACYCNPJ0001"','"LEGACYCNPJ0002"','{}'),
('client','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',NULL,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','updated','primary_contact_email','"legacy-old@audit.invalid"','"legacy-new@audit.invalid"','{}'),
('client','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',NULL,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','updated','contacts_batch',NULL,'{"cnpj":"LEGACYAGGCNPJ","focal_point_email":"legacy-agg@audit.invalid"}','{}');

-- Eventos NOVOS via triggers, ator = admin
BEGIN;
SET LOCAL "request.jwt.claim.sub"='11111111-1111-4111-8111-111111111111';
INSERT INTO public.operation_financials(operation_id,monthly_recurring_revenue,notification_webhook_url) VALUES('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',9999.99,'https://example.invalid/SYNTHETIC-PRIVATE-WEBHOOK');
UPDATE public.operation_financials SET monthly_recurring_revenue=9876.54,monthly_fixed_cost=1234.56,tax_rate_pct=6.5,notification_webhook_url='https://example.invalid/NEW-WEBHOOK' WHERE operation_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
INSERT INTO public.client_sensitive_contacts(client_id,cnpj,primary_contact_email,primary_contact_name) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','12345678000199','before@audit.invalid','NOME PRINCIPAL SYNTH');
UPDATE public.client_sensitive_contacts SET cnpj='98765432000188',primary_contact_email='after@audit.invalid',primary_contact_name='NOME PRINCIPAL NOVO' WHERE client_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
-- evento NÃO sensível (controle positivo de operação legítima)
UPDATE public.operations SET name='SYNTHETIC OP A RENOMEADA' WHERE id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
UPDATE public.clients SET name='SYNTHETIC CLIENT A RENOMEADO' WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
COMMIT;

SELECT count(*) AS total FROM public.activity_events \gset
\echo INFO total_events_superuser=:total

\echo === MEMBRO da operação A (member-a)
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='22222222-2222-4222-8222-222222222222';
SELECT 'CHECK member_sees_zero_financial_op_events ' || CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events WHERE subject_type='operation' AND (field_key IN ('operation_financials','recurrence','monthly_recurring_revenue','monthly_fixed_cost','tax_rate_pct','notification_webhook_url'))) s;
SELECT 'CHECK member_sees_zero_legacy_aggregate_created_with_mrr ' || CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events WHERE new_value ? 'monthly_recurring_revenue') s;
SELECT 'CHECK member_sees_zero_metadata_tax ' || CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events WHERE metadata ? 'tax_rate_pct') s;
SELECT 'CHECK member_sees_zero_contact_events_client ' || CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events WHERE subject_type='client' AND field_key IN ('cnpj','primary_contact_email','primary_contact_name','sensitive_contacts','contacts_batch')) s;
SELECT 'CHECK member_no_secret_text_anywhere_in_rows ' || CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events ae WHERE to_jsonb(ae)::text ~ '(9876|1234\.56|9999\.99|3333\.33|7\.77|SYNTHETIC-PRIVATE-WEBHOOK|NEW-WEBHOOK|LEGACY-AGG|12345678000199|98765432000188|LEGACYCNPJ|LEGACYAGG|before@audit|after@audit|legacy-(old|new|agg)@audit|NOME PRINCIPAL)') s;
SELECT 'CHECK member_still_sees_nonsensitive_op_event(controle) ' || CASE WHEN n>=1 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events WHERE subject_type='operation' AND field_key='name') s;
SELECT 'CHECK member_still_sees_client_name_event(controle) ' || CASE WHEN n>=1 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events WHERE subject_type='client' AND field_key='name') s;
SELECT 'CHECK member_cannot_read_financials_table(controle) ' || CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.operation_financials) s;
ROLLBACK;

\echo === MEMBRO sem vínculo / PARCEIRO
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='33333333-3333-4333-8333-333333333333';
SELECT 'CHECK nolink_sees_zero_events ' || CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events) s;
ROLLBACK;
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='44444444-4444-4444-8444-444444444444';
SELECT 'CHECK partner_sees_zero_sensitive ' || CASE WHEN n=0 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events WHERE field_key IN ('monthly_recurring_revenue','cnpj','operation_financials')) s;
ROLLBACK;

\echo === ADMIN (trilha administrativa preservada)
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='11111111-1111-4111-8111-111111111111';
SELECT 'CHECK admin_sees_financial_events ' || CASE WHEN n>=7 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events WHERE subject_type='operation' AND (field_key IN ('operation_financials','recurrence','monthly_recurring_revenue','monthly_fixed_cost','tax_rate_pct','notification_webhook_url') OR new_value ? 'monthly_recurring_revenue' OR metadata ? 'tax_rate_pct')) s;
SELECT 'CHECK admin_sees_contact_events ' || CASE WHEN n>=6 THEN 'PASS' ELSE 'FAIL' END || ' n='||n FROM (SELECT count(*) n FROM public.activity_events WHERE subject_type='client' AND (field_key IN ('cnpj','primary_contact_email','primary_contact_name','sensitive_contacts','contacts_batch'))) s;
SELECT 'CHECK admin_sees_all_rows_same_as_superuser ' || CASE WHEN a=b THEN 'PASS' ELSE 'FAIL' END || ' admin='||a||' total='||b FROM (SELECT (SELECT count(*) FROM public.activity_events) a, :total::bigint b) s;
ROLLBACK;
