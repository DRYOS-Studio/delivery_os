-- PR2 clareza financeira: contas a pagar reais, DAS D+20, caixa inicial negativo permitido.

-- CFO: saldo inicial pode ser negativo.
ALTER TABLE public.financial_settings
  DROP CONSTRAINT IF EXISTS chk_financial_settings_initial_balance_nonneg;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'account_payable_kind') THEN
    CREATE TYPE public.account_payable_kind AS ENUM (
      'operation_cost',
      'tool_subscription',
      'contractor',
      'tax_das',
      'other'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'account_payable_status') THEN
    CREATE TYPE public.account_payable_status AS ENUM (
      'prevista',
      'paga',
      'cancelada'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'account_payable_category') THEN
    CREATE TYPE public.account_payable_category AS ENUM (
      'ferramentas',
      'servicos',
      'time',
      'impostos',
      'outros'
    );
  END IF;
END $$;

COMMENT ON TYPE public.account_payable_kind IS
  'financeiro: origem do lançamento real de saída de caixa.';
COMMENT ON TYPE public.account_payable_status IS
  'financeiro: status da conta a pagar real.';
COMMENT ON TYPE public.account_payable_category IS
  'financeiro: categoria contábil da saída (sem valor genérico ou vazio).';

CREATE TABLE IF NOT EXISTS public.accounts_payable (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  description         text NOT NULL,
  category            public.account_payable_category NOT NULL,
  kind                public.account_payable_kind NOT NULL,
  competence_month    date NOT NULL,
  due_date            date NOT NULL,
  amount              numeric(14, 2) NOT NULL,
  status              public.account_payable_status NOT NULL DEFAULT 'prevista',
  paid_at             date,
  paid_amount         numeric(14, 2),
  operation_id        uuid,
  operation_cost_id   uuid,
  notes               text,
  auto_generated      boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_accounts_payable_operation
    FOREIGN KEY (operation_id) REFERENCES public.operations (id) ON DELETE SET NULL,
  CONSTRAINT fk_accounts_payable_operation_cost
    FOREIGN KEY (operation_cost_id) REFERENCES public.operation_costs (id) ON DELETE SET NULL,
  CONSTRAINT chk_accounts_payable_description_len
    CHECK (char_length(trim(description)) >= 2 AND char_length(description) <= 500),
  CONSTRAINT chk_accounts_payable_amount_positive
    CHECK (amount > 0),
  CONSTRAINT chk_accounts_payable_competence_first_day
    CHECK (competence_month = date_trunc('month', competence_month::timestamp)::date),
  CONSTRAINT chk_accounts_payable_paid_amount_nonneg
    CHECK (paid_amount IS NULL OR paid_amount >= 0),
  CONSTRAINT chk_accounts_payable_paid_when_paga
    CHECK (
      (status = 'paga' AND paid_at IS NOT NULL AND paid_amount IS NOT NULL AND paid_amount > 0)
      OR (status <> 'paga' AND paid_at IS NULL AND paid_amount IS NULL)
    ),
  CONSTRAINT chk_accounts_payable_category_known
    CHECK (category::text <> '' AND category::text <> 'a_classificar')
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_accounts_payable_op_cost_competence_active
  ON public.accounts_payable (operation_cost_id, competence_month)
  WHERE operation_cost_id IS NOT NULL AND status <> 'cancelada';

CREATE UNIQUE INDEX IF NOT EXISTS uq_accounts_payable_tax_das_competence_active
  ON public.accounts_payable (competence_month)
  WHERE kind = 'tax_das' AND status <> 'cancelada';

CREATE INDEX IF NOT EXISTS idx_accounts_payable_competence
  ON public.accounts_payable (competence_month DESC);

CREATE INDEX IF NOT EXISTS idx_accounts_payable_due_status
  ON public.accounts_payable (due_date DESC, status)
  WHERE status <> 'cancelada';

CREATE INDEX IF NOT EXISTS idx_accounts_payable_category
  ON public.accounts_payable (category)
  WHERE status <> 'cancelada';

COMMENT ON TABLE public.accounts_payable IS
  'financeiro: contas a pagar reais (saídas de caixa). Geração idempotente por custo recorrente e DAS. RLS admin-only.';
COMMENT ON COLUMN public.accounts_payable.competence_month IS
  'Competência contábil (1º dia do mês), alinhado a client_charges.competence.';
COMMENT ON COLUMN public.accounts_payable.kind IS
  'Origem: custo de operação, assinatura, prestador, guia DAS ou outro.';
COMMENT ON COLUMN public.accounts_payable.auto_generated IS
  'True quando criado pela rotina mensal (custos recorrentes ou sugestão DAS).';

DROP TRIGGER IF EXISTS set_accounts_payable_updated_at ON public.accounts_payable;
CREATE TRIGGER set_accounts_payable_updated_at
  BEFORE UPDATE ON public.accounts_payable
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.accounts_payable ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS accounts_payable_admin_all ON public.accounts_payable;
CREATE POLICY accounts_payable_admin_all ON public.accounts_payable
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

NOTIFY pgrst, 'reload schema';