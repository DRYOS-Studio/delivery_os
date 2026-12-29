-- Ajustes pós-revisão: REVOKE RPC, vínculo de cobranças, D0, liberação permanente.

CREATE OR REPLACE FUNCTION public.sync_client_onboarding_d0_from_contracts(p_client_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_d0 date;
BEGIN
  IF NOT public.client_in_contract_gate(p_client_id) THEN
    RETURN;
  END IF;
  IF public.client_has_any_operation(p_client_id) THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.client_contract_gates g
    WHERE g.client_id = p_client_id
      AND g.override_at IS NOT NULL
  ) THEN
    RETURN;
  END IF;

  SELECT min(c.start_date) INTO v_d0
  FROM public.client_contracts c
  WHERE c.client_id = p_client_id
    AND c.status = 'vigente'
    AND c.start_date IS NOT NULL;

  UPDATE public.clients cl
  SET onboarding_d0 = v_d0
  WHERE cl.id = p_client_id
    AND cl.onboarding_d0 IS DISTINCT FROM v_d0;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_operations_link_contracts_on_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.client_in_contract_gate(NEW.client_id) THEN
    RETURN NEW;
  END IF;

  UPDATE public.client_contracts cc
  SET operation_id = NEW.id
  WHERE cc.client_id = NEW.client_id
    AND cc.status = 'vigente'
    AND cc.operation_id IS NULL;

  UPDATE public.client_charges ch
  SET operation_id = NEW.id
  WHERE ch.operation_id IS NULL
    AND ch.client_contract_id IN (
      SELECT cc.id
      FROM public.client_contracts cc
      WHERE cc.client_id = NEW.client_id
        AND cc.status = 'vigente'
        AND cc.operation_id = NEW.id
    );

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_client_contract_gates_override()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sp_today date;
BEGIN
  IF OLD.override_at IS NOT NULL THEN
    IF NEW.override_reason IS DISTINCT FROM OLD.override_reason
       OR NEW.override_at IS DISTINCT FROM OLD.override_at
       OR NEW.override_by IS DISTINCT FROM OLD.override_by THEN
      RAISE EXCEPTION 'Liberação manual é permanente e não pode ser alterada.'
        USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.override_reason IS NOT NULL AND OLD.override_reason IS NULL THEN
    NEW.override_at := now();
    NEW.override_by := COALESCE(auth.uid(), NEW.override_by);
    IF NEW.override_by IS NULL THEN
      RAISE EXCEPTION 'Liberação manual exige usuário autenticado.'
        USING ERRCODE = 'P0001';
    END IF;
    v_sp_today := (timezone('America/Sao_Paulo', now()))::date;
    UPDATE public.clients c
    SET onboarding_d0 = COALESCE(c.onboarding_d0, v_sp_today)
    WHERE c.id = NEW.client_id;
  ELSIF NEW.override_reason IS NULL AND OLD.override_reason IS NULL THEN
    NEW.override_at := NULL;
    NEW.override_by := NULL;
  END IF;

  RETURN NEW;
END;
$$;

-- Backfill idempotente: D0 de vigência para quem já tem contrato; senão limpa D0 de aprovação.
WITH vig AS (
  SELECT cc.client_id, min(cc.start_date) AS d0
  FROM public.client_contracts cc
  WHERE cc.status = 'vigente'
    AND cc.start_date IS NOT NULL
  GROUP BY cc.client_id
)
UPDATE public.clients c
SET onboarding_d0 = vig.d0
FROM vig
WHERE c.id = vig.client_id
  AND EXISTS (
    SELECT 1
    FROM public.client_contract_gates g
    WHERE g.client_id = c.id
      AND g.override_at IS NULL
  )
  AND NOT EXISTS (SELECT 1 FROM public.operations o WHERE o.client_id = c.id)
  AND c.onboarding_d0 IS DISTINCT FROM vig.d0;

UPDATE public.clients c
SET onboarding_d0 = NULL
WHERE c.onboarding_d0 IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM public.client_contract_gates g
    WHERE g.client_id = c.id
      AND g.override_at IS NULL
  )
  AND NOT EXISTS (SELECT 1 FROM public.operations o WHERE o.client_id = c.id)
  AND NOT EXISTS (
    SELECT 1
    FROM public.client_contracts cc
    WHERE cc.client_id = c.id
      AND cc.status = 'vigente'
      AND cc.start_date IS NOT NULL
  );

REVOKE ALL ON FUNCTION public.operation_contract_gate_message() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.client_in_contract_gate(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.client_has_any_operation(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.client_has_vigente_contract(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.client_contract_gate_allows_operation(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_client_onboarding_d0_from_contracts(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gated_client_contract_transition_allowed(
  public.client_contract_status,
  public.client_contract_status
) FROM PUBLIC, anon, authenticated;