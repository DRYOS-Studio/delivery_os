-- Enum: etapa aguardando assinatura (separado: valor novo não pode na mesma transação do uso).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'client_contract_status'
      AND e.enumlabel = 'aguardando_assinatura'
  ) THEN
    ALTER TYPE public.client_contract_status ADD VALUE 'aguardando_assinatura';
  END IF;
END $$;