-- PR1 clareza financeira: liquidação em cobranças, caixa inicial, contratos em teste, implantação com data própria.

-- 1) Liquidação / taxas em client_charges
ALTER TABLE public.client_charges
  ADD COLUMN IF NOT EXISTS gateway_fee numeric(14, 2),
  ADD COLUMN IF NOT EXISTS net_received numeric(14, 2),
  ADD COLUMN IF NOT EXISTS settled_at date;

ALTER TABLE public.client_charges
  DROP CONSTRAINT IF EXISTS chk_client_charges_gateway_fee_nonneg;

ALTER TABLE public.client_charges
  ADD CONSTRAINT chk_client_charges_gateway_fee_nonneg
  CHECK (gateway_fee IS NULL OR gateway_fee >= 0);

ALTER TABLE public.client_charges
  DROP CONSTRAINT IF EXISTS chk_client_charges_net_received_nonneg;

ALTER TABLE public.client_charges
  ADD CONSTRAINT chk_client_charges_net_received_nonneg
  CHECK (net_received IS NULL OR net_received >= 0);

ALTER TABLE public.client_charges
  DROP CONSTRAINT IF EXISTS chk_client_charges_net_received_lte_paid;

ALTER TABLE public.client_charges
  ADD CONSTRAINT chk_client_charges_net_received_lte_paid
  CHECK (
    net_received IS NULL
    OR paid_amount IS NULL
    OR net_received <= paid_amount
  );

COMMENT ON COLUMN public.client_charges.gateway_fee IS
  'Taxa do gateway/cartão/antecipação (R$). Opcional; reduz o líquido em caixa.';
COMMENT ON COLUMN public.client_charges.net_received IS
  'Valor líquido creditado em conta. Pode ser informado ou derivado de paid_amount − gateway_fee.';
COMMENT ON COLUMN public.client_charges.settled_at IS
  'Data em que o valor caiu (ou cairá) no banco — distinto de paid_at (competência de baixa).';

-- Avulsa pode referenciar contrato (cobrança retroativa vinculada).
ALTER TABLE public.client_charges
  DROP CONSTRAINT IF EXISTS chk_client_charges_avulsa_no_contract;

-- 2) Configurações financeiras globais (singleton)
CREATE TABLE IF NOT EXISTS public.financial_settings (
  id                    uuid PRIMARY KEY DEFAULT '00000000-0000-0000-0000-000000000001'::uuid,
  initial_cash_balance  numeric(14, 2),
  initial_cash_date     date,
  notes                 text,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_financial_settings_singleton
    CHECK (id = '00000000-0000-0000-0000-000000000001'::uuid),
  CONSTRAINT chk_financial_settings_initial_balance_nonneg
    CHECK (initial_cash_balance IS NULL OR initial_cash_balance >= 0)
);

COMMENT ON TABLE public.financial_settings IS
  'financeiro: caixa inicial e parâmetros globais (singleton). Admin-only via RLS.';

INSERT INTO public.financial_settings (id)
VALUES ('00000000-0000-0000-0000-000000000001'::uuid)
ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS set_financial_settings_updated_at ON public.financial_settings;
CREATE TRIGGER set_financial_settings_updated_at
  BEFORE UPDATE ON public.financial_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.financial_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS financial_settings_admin_all ON public.financial_settings;
CREATE POLICY financial_settings_admin_all ON public.financial_settings
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3) Contrato em período de teste
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'client_contract_status'
      AND e.enumlabel = 'em_teste'
  ) THEN
    ALTER TYPE public.client_contract_status ADD VALUE 'em_teste';
  END IF;
END $$;

ALTER TABLE public.client_contracts
  ADD COLUMN IF NOT EXISTS implementation_fee_date date;

COMMENT ON COLUMN public.client_contracts.implementation_fee_date IS
  'Data de referência da cobrança de implantação (competência/vencimento); se null, usa first_billing_date.';

NOTIFY pgrst, 'reload schema';