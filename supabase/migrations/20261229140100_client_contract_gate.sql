-- Trava de contrato na entrada de cliente: gates, status_changed_at e triggers.

ALTER TABLE public.client_contracts
  ADD COLUMN IF NOT EXISTS status_changed_at timestamptz;

COMMENT ON COLUMN public.client_contracts.status_changed_at IS
  'Momento da última troca de status; preenchido pelo banco na criação e em cada mudança.';

CREATE TABLE IF NOT EXISTS public.client_contract_gates (
  client_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  override_reason text,
  override_by uuid,
  override_at timestamptz,
  CONSTRAINT fk_client_contract_gates_client
    FOREIGN KEY (client_id) REFERENCES public.clients (id) ON DELETE CASCADE,
  CONSTRAINT fk_client_contract_gates_override_by
    FOREIGN KEY (override_by) REFERENCES auth.users (id),
  CONSTRAINT chk_client_contract_gates_override_reason
    CHECK (
      override_reason IS NULL
      OR (char_length(trim(override_reason)) >= 3 AND char_length(override_reason) <= 500)
    ),
  CONSTRAINT chk_client_contract_gates_override_pair
    CHECK (
      (override_reason IS NULL AND override_at IS NULL AND override_by IS NULL)
      OR (
        override_reason IS NOT NULL
        AND override_at IS NOT NULL
        AND override_by IS NOT NULL
      )
    )
);

COMMENT ON TABLE public.client_contract_gates IS
  'entrada: trava de contrato antes da primeira operação. Sem linha = cliente isento (legado).';

ALTER TABLE public.client_contract_gates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS client_contract_gates_admin_select ON public.client_contract_gates;
CREATE POLICY client_contract_gates_admin_select ON public.client_contract_gates
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS client_contract_gates_admin_update ON public.client_contract_gates;
CREATE POLICY client_contract_gates_admin_update ON public.client_contract_gates
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Mensagem única usada pelo app e MCP (sem valores de contrato).
CREATE OR REPLACE FUNCTION public.operation_contract_gate_message()
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT 'Operação bloqueada: marque o contrato como assinado ou peça a liberação a um admin.';
$$;

CREATE OR REPLACE FUNCTION public.client_in_contract_gate(p_client_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.client_contract_gates g WHERE g.client_id = p_client_id
  );
$$;

CREATE OR REPLACE FUNCTION public.client_has_any_operation(p_client_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.operations o WHERE o.client_id = p_client_id
  );
$$;

CREATE OR REPLACE FUNCTION public.client_has_vigente_contract(p_client_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.client_contracts c
    WHERE c.client_id = p_client_id
      AND c.status = 'vigente'
  );
$$;

CREATE OR REPLACE FUNCTION public.client_contract_gate_allows_operation(p_client_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    NOT public.client_in_contract_gate(p_client_id)
    OR EXISTS (
      SELECT 1
      FROM public.client_contract_gates g
      WHERE g.client_id = p_client_id
        AND g.override_at IS NOT NULL
    )
    OR public.client_has_any_operation(p_client_id)
    OR public.client_has_vigente_contract(p_client_id);
$$;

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

  SELECT min(c.start_date) INTO v_d0
  FROM public.client_contracts c
  WHERE c.client_id = p_client_id
    AND c.status = 'vigente'
    AND c.start_date IS NOT NULL;

  UPDATE public.clients cl
  SET onboarding_d0 = v_d0
  WHERE cl.id = p_client_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_clients_insert_contract_gate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.client_contract_gates (client_id)
  VALUES (NEW.id)
  ON CONFLICT (client_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS clients_insert_contract_gate ON public.clients;
CREATE TRIGGER clients_insert_contract_gate
  AFTER INSERT ON public.clients
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_clients_insert_contract_gate();

CREATE OR REPLACE FUNCTION public.trg_operations_contract_gate_check()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_client_id uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_client_id := NEW.client_id;
  ELSIF TG_OP = 'UPDATE' AND NEW.client_id IS DISTINCT FROM OLD.client_id THEN
    v_client_id := NEW.client_id;
  ELSE
    RETURN NEW;
  END IF;

  IF NOT public.client_contract_gate_allows_operation(v_client_id) THEN
    RAISE EXCEPTION '%', public.operation_contract_gate_message()
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS operations_contract_gate_check ON public.operations;
CREATE TRIGGER operations_contract_gate_check
  BEFORE INSERT OR UPDATE OF client_id ON public.operations
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_operations_contract_gate_check();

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
  WHERE ch.client_contract_id IN (
      SELECT cc.id
      FROM public.client_contracts cc
      WHERE cc.client_id = NEW.client_id
        AND cc.status = 'vigente'
    )
    AND ch.operation_id IS NULL;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS operations_link_contracts_on_insert ON public.operations;
CREATE TRIGGER operations_link_contracts_on_insert
  AFTER INSERT ON public.operations
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_operations_link_contracts_on_insert();

CREATE OR REPLACE FUNCTION public.gated_client_contract_transition_allowed(
  p_old public.client_contract_status,
  p_new public.client_contract_status
)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
BEGIN
  IF p_old IS NOT DISTINCT FROM p_new THEN
    RETURN true;
  END IF;

  IF p_old IS NULL THEN
    RETURN p_new IN (
      'rascunho',
      'aguardando_assinatura',
      'em_teste',
      'vigente'
    );
  END IF;

  IF p_old = 'rascunho' THEN
    RETURN p_new IN (
      'aguardando_assinatura',
      'em_teste',
      'vigente',
      'encerrada'
    );
  END IF;

  IF p_old = 'aguardando_assinatura' THEN
    RETURN p_new IN ('rascunho', 'vigente', 'encerrada');
  END IF;

  IF p_old = 'em_teste' THEN
    RETURN p_new IN (
      'rascunho',
      'aguardando_assinatura',
      'vigente',
      'encerrada'
    );
  END IF;

  IF p_old = 'vigente' THEN
    RETURN p_new = 'encerrada';
  END IF;

  IF p_old = 'encerrada' THEN
    RETURN false;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_client_contracts_gate_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.status_changed_at := COALESCE(NEW.status_changed_at, now());
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      NEW.status_changed_at := now();
    END IF;
  END IF;

  IF public.client_in_contract_gate(NEW.client_id) THEN
    IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT public.gated_client_contract_transition_allowed(
        CASE WHEN TG_OP = 'INSERT' THEN NULL::public.client_contract_status ELSE OLD.status END,
        NEW.status
      ) THEN
        RAISE EXCEPTION 'Transição de status de contrato não permitida para este cliente.'
          USING ERRCODE = 'P0001';
      END IF;
    END IF;

    IF NEW.status = 'vigente'
       AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
      IF NEW.start_date IS NULL THEN
        RAISE EXCEPTION 'Início da vigência é obrigatório para marcar o contrato como assinado.'
          USING ERRCODE = 'P0001';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS client_contracts_gate_rules ON public.client_contracts;
CREATE TRIGGER client_contracts_gate_rules
  BEFORE INSERT OR UPDATE ON public.client_contracts
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_client_contracts_gate_rules();

CREATE OR REPLACE FUNCTION public.trg_client_contracts_sync_onboarding_d0()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_client_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_client_id := OLD.client_id;
  ELSE
    v_client_id := NEW.client_id;
  END IF;

  PERFORM public.sync_client_onboarding_d0_from_contracts(v_client_id);
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS client_contracts_sync_onboarding_d0 ON public.client_contracts;
CREATE TRIGGER client_contracts_sync_onboarding_d0
  AFTER INSERT OR UPDATE OF status, start_date OR DELETE ON public.client_contracts
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_client_contracts_sync_onboarding_d0();

CREATE OR REPLACE FUNCTION public.trg_client_contract_gates_override()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sp_today date;
BEGIN
  IF NEW.override_reason IS NOT NULL
     AND OLD.override_reason IS NULL
     AND NEW.override_at IS NULL THEN
    NEW.override_at := now();
    NEW.override_by := auth.uid();
  END IF;

  IF NEW.override_reason IS NOT NULL
     AND NEW.override_at IS NOT NULL
     AND OLD.override_at IS NULL THEN
    v_sp_today := (timezone('America/Sao_Paulo', now()))::date;
    UPDATE public.clients c
    SET onboarding_d0 = COALESCE(c.onboarding_d0, v_sp_today)
    WHERE c.id = NEW.client_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS client_contract_gates_override ON public.client_contract_gates;
CREATE TRIGGER client_contract_gates_override
  BEFORE UPDATE ON public.client_contract_gates
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_client_contract_gates_override();

-- Backfill: aprovados por convite sem operação entram na trava; limpa D0 gravado na aprovação.
INSERT INTO public.client_contract_gates (client_id, created_at)
SELECT DISTINCT c.id, COALESCE(i.approved_at, now())
FROM public.clients c
JOIN public.client_registration_invitations i
  ON i.approved_client_id = c.id
  AND i.status = 'aprovado'
WHERE c.archived_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM public.operations o WHERE o.client_id = c.id)
ON CONFLICT (client_id) DO NOTHING;

UPDATE public.clients c
SET onboarding_d0 = NULL
WHERE c.onboarding_d0 IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM public.client_contract_gates g
    WHERE g.client_id = c.id
      AND g.override_at IS NULL
  )
  AND NOT EXISTS (SELECT 1 FROM public.operations o WHERE o.client_id = c.id);