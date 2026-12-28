-- PR3 clareza financeira: meta de lucro, passivos, degraus de contrato, migração company_payables, webhook Asaas.

-- Meta mensal de lucro líquido (singleton financial_settings).
ALTER TABLE public.financial_settings
  ADD COLUMN IF NOT EXISTS monthly_profit_goal numeric(14, 2) NOT NULL DEFAULT 25000.00;

ALTER TABLE public.financial_settings
  DROP CONSTRAINT IF EXISTS chk_financial_settings_monthly_profit_goal_nonneg;

ALTER TABLE public.financial_settings
  ADD CONSTRAINT chk_financial_settings_monthly_profit_goal_nonneg
  CHECK (monthly_profit_goal >= 0);

COMMENT ON COLUMN public.financial_settings.monthly_profit_goal IS
  'financeiro: meta mensal de lucro líquido (DRE competência) em R$.';

-- Migração legado company_payables → accounts_payable.
ALTER TABLE public.accounts_payable
  ADD COLUMN IF NOT EXISTS legacy_company_payable_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS uq_accounts_payable_legacy_company_payable
  ON public.accounts_payable (legacy_company_payable_id)
  WHERE legacy_company_payable_id IS NOT NULL;

COMMENT ON COLUMN public.accounts_payable.legacy_company_payable_id IS
  'financeiro: FK lógica ao company_payables migrado (idempotência).';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'company_payables'
  ) THEN
    INSERT INTO public.accounts_payable (
      description,
      category,
      kind,
      competence_month,
      due_date,
      amount,
      status,
      paid_at,
      paid_amount,
      operation_id,
      notes,
      auto_generated,
      legacy_company_payable_id
    )
    SELECT
      cp.description,
      cp.category::text::public.account_payable_category,
      'other'::public.account_payable_kind,
      date_trunc('month', cp.due_date)::date,
      cp.due_date,
      cp.amount,
      CASE
        WHEN cp.paid_at IS NOT NULL AND cp.paid_amount IS NOT NULL AND cp.paid_amount > 0
        THEN 'paga'::public.account_payable_status
        ELSE 'prevista'::public.account_payable_status
      END,
      cp.paid_at,
      cp.paid_amount,
      cp.operation_id,
      cp.notes,
      false,
      cp.id
    FROM public.company_payables cp
    WHERE cp.voided_at IS NULL
    ON CONFLICT (legacy_company_payable_id) WHERE legacy_company_payable_id IS NOT NULL
    DO NOTHING;
  END IF;
END $$;

-- Enums passivos financeiros.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'financial_liability_kind') THEN
    CREATE TYPE public.financial_liability_kind AS ENUM (
      'emprestimo',
      'parcelamento_imposto',
      'cartao_parcelado',
      'fornecedor',
      'outro'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'financial_liability_status') THEN
    CREATE TYPE public.financial_liability_status AS ENUM (
      'ativo',
      'quitado',
      'renegociado'
    );
  END IF;
END $$;

COMMENT ON TYPE public.financial_liability_kind IS
  'financeiro: tipo de passivo/dívida Dryos.';
COMMENT ON TYPE public.financial_liability_status IS
  'financeiro: status do passivo.';

CREATE TABLE IF NOT EXISTS public.financial_liabilities (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                    text NOT NULL,
  creditor                text NOT NULL,
  kind                    public.financial_liability_kind NOT NULL,
  original_amount         numeric(14, 2) NOT NULL,
  remaining_balance       numeric(14, 2) NOT NULL,
  monthly_interest_rate   numeric(7, 4),
  total_installments      integer,
  remaining_installments  integer,
  installment_amount      numeric(14, 2),
  due_day                 integer,
  start_date              date,
  status                  public.financial_liability_status NOT NULL DEFAULT 'ativo',
  notes                   text,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_financial_liabilities_name_len
    CHECK (char_length(trim(name)) >= 2 AND char_length(name) <= 200),
  CONSTRAINT chk_financial_liabilities_creditor_len
    CHECK (char_length(trim(creditor)) >= 1 AND char_length(creditor) <= 200),
  CONSTRAINT chk_financial_liabilities_original_positive
    CHECK (original_amount > 0),
  CONSTRAINT chk_financial_liabilities_remaining_nonneg
    CHECK (remaining_balance >= 0),
  CONSTRAINT chk_financial_liabilities_due_day
    CHECK (due_day IS NULL OR (due_day >= 1 AND due_day <= 31)),
  CONSTRAINT chk_financial_liabilities_installments_nonneg
    CHECK (
      (total_installments IS NULL OR total_installments >= 0)
      AND (remaining_installments IS NULL OR remaining_installments >= 0)
    ),
  CONSTRAINT chk_financial_liabilities_installment_amount_nonneg
    CHECK (installment_amount IS NULL OR installment_amount > 0)
);

COMMENT ON TABLE public.financial_liabilities IS
  'financeiro: passivos e dívidas Dryos (empréstimos, parcelamentos). RLS admin-only.';
COMMENT ON COLUMN public.financial_liabilities.remaining_balance IS
  'Saldo devedor atual; pode ser abatido ao quitar parcela em accounts_payable.';

CREATE INDEX IF NOT EXISTS idx_financial_liabilities_status
  ON public.financial_liabilities (status)
  WHERE status = 'ativo';

DROP TRIGGER IF EXISTS set_financial_liabilities_updated_at ON public.financial_liabilities;
CREATE TRIGGER set_financial_liabilities_updated_at
  BEFORE UPDATE ON public.financial_liabilities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.financial_liabilities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS financial_liabilities_admin_all ON public.financial_liabilities;
CREATE POLICY financial_liabilities_admin_all ON public.financial_liabilities
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

ALTER TABLE public.accounts_payable
  ADD COLUMN IF NOT EXISTS liability_id uuid;

ALTER TABLE public.accounts_payable
  DROP CONSTRAINT IF EXISTS fk_accounts_payable_liability;

ALTER TABLE public.accounts_payable
  ADD CONSTRAINT fk_accounts_payable_liability
  FOREIGN KEY (liability_id) REFERENCES public.financial_liabilities (id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_accounts_payable_liability_competence_active
  ON public.accounts_payable (liability_id, competence_month)
  WHERE liability_id IS NOT NULL AND status <> 'cancelada';

COMMENT ON COLUMN public.accounts_payable.liability_id IS
  'financeiro: parcela gerada a partir de financial_liabilities (geração idempotente por competência).';

-- Degraus de preço em contratos.
CREATE TABLE IF NOT EXISTS public.contract_price_steps (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id     uuid NOT NULL,
  effective_from  date NOT NULL,
  monthly_amount  numeric(14, 2) NOT NULL,
  notes           text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_contract_price_steps_contract
    FOREIGN KEY (contract_id) REFERENCES public.client_contracts (id) ON DELETE CASCADE,
  CONSTRAINT chk_contract_price_steps_effective_first_day
    CHECK (effective_from = date_trunc('month', effective_from::timestamp)::date),
  CONSTRAINT chk_contract_price_steps_monthly_positive
    CHECK (monthly_amount > 0),
  CONSTRAINT uq_contract_price_steps_contract_effective
    UNIQUE (contract_id, effective_from)
);

COMMENT ON TABLE public.contract_price_steps IS
  'financeiro: degraus de mensalidade por contrato (effective_from = 1º dia do mês). RLS admin-only.';
COMMENT ON COLUMN public.contract_price_steps.effective_from IS
  'Vigência a partir deste mês (inclusive) para geração de cobranças.';

CREATE INDEX IF NOT EXISTS idx_contract_price_steps_contract
  ON public.contract_price_steps (contract_id, effective_from DESC);

DROP TRIGGER IF EXISTS set_contract_price_steps_updated_at ON public.contract_price_steps;
CREATE TRIGGER set_contract_price_steps_updated_at
  BEFORE UPDATE ON public.contract_price_steps
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.contract_price_steps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS contract_price_steps_admin_all ON public.contract_price_steps;
CREATE POLICY contract_price_steps_admin_all ON public.contract_price_steps
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Asaas webhook / cobranças.
ALTER TABLE public.client_charges
  ADD COLUMN IF NOT EXISTS asaas_payment_id text;

CREATE UNIQUE INDEX IF NOT EXISTS uq_client_charges_asaas_payment_id
  ON public.client_charges (asaas_payment_id)
  WHERE asaas_payment_id IS NOT NULL;

COMMENT ON COLUMN public.client_charges.asaas_payment_id IS
  'financeiro: ID do pagamento no Asaas (idempotência do webhook).';

CREATE TABLE IF NOT EXISTS public.asaas_webhook_events (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id           text NOT NULL,
  event_type         text NOT NULL,
  asaas_payment_id   text,
  client_charge_id   uuid,
  payload            jsonb NOT NULL,
  processed_at       timestamptz,
  status             text NOT NULL,
  error_message      text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_asaas_webhook_events_client_charge
    FOREIGN KEY (client_charge_id) REFERENCES public.client_charges (id) ON DELETE SET NULL,
  CONSTRAINT chk_asaas_webhook_events_status
    CHECK (status IN ('processed', 'ignored', 'error')),
  CONSTRAINT uq_asaas_webhook_events_event_id UNIQUE (event_id)
);

COMMENT ON TABLE public.asaas_webhook_events IS
  'financeiro: log idempotente de eventos do webhook Asaas. RLS admin-only.';

CREATE INDEX IF NOT EXISTS idx_asaas_webhook_events_payment
  ON public.asaas_webhook_events (asaas_payment_id)
  WHERE asaas_payment_id IS NOT NULL;

ALTER TABLE public.asaas_webhook_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS asaas_webhook_events_admin_all ON public.asaas_webhook_events;
CREATE POLICY asaas_webhook_events_admin_all ON public.asaas_webhook_events
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

NOTIFY pgrst, 'reload schema';