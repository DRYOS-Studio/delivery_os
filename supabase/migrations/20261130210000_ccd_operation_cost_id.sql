-- Vínculo custo de comissão ↔ despesa do recebimento (idempotência ao auto-criar).

ALTER TABLE public.client_charge_disbursements
  ADD COLUMN IF NOT EXISTS operation_cost_id uuid;

ALTER TABLE public.client_charge_disbursements
  DROP CONSTRAINT IF EXISTS fk_ccd_operation_cost;
ALTER TABLE public.client_charge_disbursements
  ADD CONSTRAINT fk_ccd_operation_cost
  FOREIGN KEY (operation_cost_id)
  REFERENCES public.operation_costs (id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_ccd_charge_operation_cost
  ON public.client_charge_disbursements (client_charge_id, operation_cost_id)
  WHERE operation_cost_id IS NOT NULL
    AND category = 'comissao'::public.client_charge_disbursement_category;

COMMENT ON COLUMN public.client_charge_disbursements.operation_cost_id IS
  'recebimento: custo de comissão da operação que gerou esta despesa; UNIQUE por cobrança+custo.';

NOTIFY pgrst, 'reload schema';