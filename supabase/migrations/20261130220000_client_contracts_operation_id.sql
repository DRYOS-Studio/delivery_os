-- Contrato pode apontar para a operação comercial que as cobranças representam.

ALTER TABLE public.client_contracts
  ADD COLUMN IF NOT EXISTS operation_id uuid;

ALTER TABLE public.client_contracts
  DROP CONSTRAINT IF EXISTS fk_client_contracts_operation;
ALTER TABLE public.client_contracts
  ADD CONSTRAINT fk_client_contracts_operation
  FOREIGN KEY (operation_id) REFERENCES public.operations (id) ON DELETE SET NULL;

COMMENT ON COLUMN public.client_contracts.operation_id IS
  'comercial: operação vinculada ao contrato; cobranças geradas usam este id (fallback: operação ativa mais antiga).';

CREATE OR REPLACE FUNCTION public.trg_client_contracts_operation_same_client()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.operation_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.operations o
      WHERE o.id = NEW.operation_id AND o.client_id = NEW.client_id
    ) THEN
      RAISE EXCEPTION 'operation_id deve pertencer ao mesmo client_id do contrato'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS client_contracts_operation_same_client ON public.client_contracts;
CREATE TRIGGER client_contracts_operation_same_client
  BEFORE INSERT OR UPDATE OF operation_id, client_id
  ON public.client_contracts
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_client_contracts_operation_same_client();

NOTIFY pgrst, 'reload schema';