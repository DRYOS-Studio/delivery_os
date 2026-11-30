-- cliente: amplia payment_day_of_month para 1–30 (vencimento em meses curtos usa último dia na geração de cobranças).

ALTER TABLE public.client_contracts
  DROP CONSTRAINT IF EXISTS chk_client_contracts_payment_day;

ALTER TABLE public.client_contracts
  ADD CONSTRAINT chk_client_contracts_payment_day
    CHECK (payment_day_of_month IS NULL OR (payment_day_of_month >= 1 AND payment_day_of_month <= 30));

COMMENT ON COLUMN public.client_contracts.payment_day_of_month IS
  'cliente: dia fixo mensal de vencimento (1–30). Meses com menos dias: cobrança no último dia (clamp na geração).';