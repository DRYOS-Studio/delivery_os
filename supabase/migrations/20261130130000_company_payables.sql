-- Contas a pagar da DRYOS + vencimento editável em despesas do recebimento (outros).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'company_payable_category') THEN
    CREATE TYPE public.company_payable_category AS ENUM (
      'ferramentas',
      'servicos',
      'time',
      'impostos',
      'outros'
    );
  END IF;
END $$;

COMMENT ON TYPE public.company_payable_category IS
  'financeiro: categoria de conta a pagar interna Dryos.';

ALTER TABLE public.client_charge_disbursements
  ADD COLUMN IF NOT EXISTS due_date date;

COMMENT ON COLUMN public.client_charge_disbursements.due_date IS
  'recebimento: vencimento da despesa; outros sem parceiro usa paid_at da cobrança se null.';

CREATE TABLE IF NOT EXISTS public.company_payables (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  description         text NOT NULL,
  category            public.company_payable_category NOT NULL,
  amount              numeric(14, 2) NOT NULL,
  due_date            date NOT NULL,
  paid_at             date,
  paid_amount         numeric(14, 2),
  payment_method      text,
  notes               text,
  client_id           uuid,
  operation_id        uuid,
  recurrence_monthly  boolean NOT NULL DEFAULT false,
  voided_at           timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_company_payables_client
    FOREIGN KEY (client_id) REFERENCES public.clients (id) ON DELETE SET NULL,
  CONSTRAINT fk_company_payables_operation
    FOREIGN KEY (operation_id) REFERENCES public.operations (id) ON DELETE SET NULL,
  CONSTRAINT chk_company_payables_amount_positive CHECK (amount > 0),
  CONSTRAINT chk_company_payables_description_len
    CHECK (char_length(trim(description)) >= 1 AND char_length(description) <= 500),
  CONSTRAINT chk_company_payables_paid_pair
    CHECK (
      (paid_at IS NULL AND paid_amount IS NULL)
      OR (paid_at IS NOT NULL AND paid_amount IS NOT NULL AND paid_amount > 0)
    )
);

CREATE INDEX IF NOT EXISTS idx_company_payables_due
  ON public.company_payables (due_date DESC)
  WHERE voided_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_company_payables_client
  ON public.company_payables (client_id)
  WHERE client_id IS NOT NULL AND voided_at IS NULL;

COMMENT ON TABLE public.company_payables IS
  'financeiro: contas a pagar internas Dryos. RLS admin-only; voided_at anula sem apagar.';

COMMENT ON COLUMN public.company_payables.recurrence_monthly IS
  'financeiro: quando true, ação "gerar próximo mês" duplica com vencimento +1 mês.';

DROP TRIGGER IF EXISTS set_company_payables_updated_at ON public.company_payables;
CREATE TRIGGER set_company_payables_updated_at
  BEFORE UPDATE ON public.company_payables
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.company_payables ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS company_payables_admin_all ON public.company_payables;
CREATE POLICY company_payables_admin_all ON public.company_payables
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

NOTIFY pgrst, 'reload schema';