\set ON_ERROR_STOP on

DO $$
DECLARE
  v_admin uuid := gen_random_uuid();
  v_member uuid := gen_random_uuid();
  v_legacy uuid := gen_random_uuid();
  v_gated uuid := gen_random_uuid();
  v_swap_target uuid := gen_random_uuid();
  v_op_legacy uuid := gen_random_uuid();
  v_op_linked uuid;
  v_op_other uuid;
  v_contract_vig uuid := gen_random_uuid();
  v_contract_other_op uuid := gen_random_uuid();
  v_chg_prev uuid := gen_random_uuid();
  v_chg_paid uuid := gen_random_uuid();
  v_chg_stays uuid := gen_random_uuid();
  v_amt numeric := 1500;
BEGIN
  INSERT INTO auth.users (id, email) VALUES
    (v_admin, 'admin-contract-gate@test'),
    (v_member, 'member-contract-gate@test');

  INSERT INTO public.profiles (id, role, name) VALUES
    (v_admin, 'admin', 'Admin Gate'),
    (v_member, 'member', 'Membro Gate')
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name;

  INSERT INTO public.clients (id, name, slug, journey_status)
  VALUES (v_legacy, 'Legacy', 'legacy-' || substr(v_legacy::text, 1, 8), 'ativo');
  DELETE FROM public.client_contract_gates WHERE client_id = v_legacy;
  INSERT INTO public.operations (id, client_id, catalog_group, name, status)
  VALUES (v_op_legacy, v_legacy, 'dryos_os', 'Op legado', 'em_construcao');

  INSERT INTO public.clients (id, name, slug, journey_status, onboarding_d0)
  VALUES (v_gated, 'Gated', 'gated-' || substr(v_gated::text, 1, 8), 'em_cadastro', '2025-12-01');
  ASSERT EXISTS (SELECT 1 FROM public.client_contract_gates WHERE client_id = v_gated);

  BEGIN
    INSERT INTO public.operations (client_id, catalog_group, name, status)
    VALUES (v_gated, 'dryos_os', 'Bloqueada', 'em_construcao');
    RAISE EXCEPTION 'falha: insert bloqueado';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%Operação bloqueada%' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  UPDATE public.client_contract_gates
  SET override_reason = 'Aceite comercial registrado em reunião'
  WHERE client_id = v_gated;
  ASSERT (
    SELECT override_at IS NOT NULL AND override_by IS NOT NULL
    FROM public.client_contract_gates
    WHERE client_id = v_gated
  );

  INSERT INTO public.operations (client_id, catalog_group, name, status)
  VALUES (v_gated, 'dryos_os', 'Op manual', 'em_construcao');

  BEGIN
    UPDATE public.client_contract_gates SET override_reason = 'outro' WHERE client_id = v_gated;
    RAISE EXCEPTION 'falha: revogar override';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%permanente%' THEN RAISE; END IF;
  END;

  DELETE FROM public.operations WHERE client_id = v_gated;
  ASSERT (SELECT onboarding_d0 FROM public.clients WHERE id = v_gated) IS NOT NULL;

  INSERT INTO public.client_contracts (
    id, client_id, label, status, start_date, monthly_value, size_bytes
  ) VALUES (
    v_contract_vig, v_gated, 'Principal', 'vigente', '2026-01-04', 3200, 0
  );
  ASSERT (SELECT onboarding_d0 FROM public.clients WHERE id = v_gated) = '2025-12-01'::date;
  PERFORM public.sync_client_onboarding_d0_from_contracts(v_gated);
  ASSERT (SELECT onboarding_d0 FROM public.clients WHERE id = v_gated) = '2025-12-01'::date;

  INSERT INTO public.client_charges (
    id, client_id, client_contract_id, charge_type, amount, competence, due_date, status
  ) VALUES
    (v_chg_prev, v_gated, v_contract_vig, 'mensalidade', v_amt, '2026-02-01', '2026-02-10', 'prevista'),
    (v_chg_paid, v_gated, v_contract_vig, 'mensalidade', v_amt, '2026-01-01', '2026-01-10', 'paga');

  INSERT INTO public.operations (client_id, catalog_group, name, status)
  VALUES (v_gated, 'dryos_os', 'Op vínculo', 'em_construcao')
  RETURNING id INTO v_op_linked;

  ASSERT (SELECT operation_id FROM public.client_contracts WHERE id = v_contract_vig) = v_op_linked;
  ASSERT (
    SELECT count(*) = 2
    FROM public.client_charges
    WHERE id IN (v_chg_prev, v_chg_paid)
      AND operation_id = v_op_linked
  );
  ASSERT (SELECT amount FROM public.client_charges WHERE id = v_chg_paid) = v_amt;

  INSERT INTO public.operations (id, client_id, catalog_group, name, status)
  VALUES (gen_random_uuid(), v_gated, 'dryos_os', 'Op outra linha', 'em_construcao')
  RETURNING id INTO v_op_other;

  INSERT INTO public.client_contracts (
    id, client_id, label, status, start_date, operation_id, size_bytes
  ) VALUES (
    v_contract_other_op, v_gated, 'Outra op', 'vigente', '2026-01-01', v_op_other, 0
  );

  INSERT INTO public.client_charges (
    id, client_id, client_contract_id, operation_id,
    charge_type, amount, competence, due_date, status
  ) VALUES (
    v_chg_stays, v_gated, v_contract_other_op, v_op_other,
    'mensalidade', 999, '2026-03-01', '2026-03-10', 'prevista'
  );

  ASSERT (SELECT operation_id FROM public.client_charges WHERE id = v_chg_stays) = v_op_other;
  ASSERT (
    SELECT operation_id FROM public.client_contracts WHERE id = v_contract_vig
  ) = v_op_linked;

  INSERT INTO public.clients (id, name, slug, journey_status)
  VALUES (v_swap_target, 'Swap', 'swap-' || substr(v_swap_target::text, 1, 8), 'em_cadastro');
  BEGIN
    UPDATE public.operations SET client_id = v_swap_target WHERE id = v_op_legacy;
    RAISE EXCEPTION 'falha: troca client_id';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%Operação bloqueada%' THEN RAISE; END IF;
  END;

  SET LOCAL ROLE rls_tester;
  PERFORM set_config('request.jwt.claim.sub', v_member::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  BEGIN
    PERFORM 1 FROM public.client_contract_gates LIMIT 1;
    RAISE EXCEPTION 'membro não deveria ler client_contract_gates';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
  RESET ROLE;

  RAISE NOTICE 'client-contract-gate-pg-test: ALL SCENARIOS PASSED';
END $$;