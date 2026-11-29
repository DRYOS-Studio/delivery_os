-- Despesas do recebimento (cobrança paga): comissão ao parceiro e outras saídas.
-- Fonte canônica de comissão por recebimento do cliente (Fase 2 parceiros).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'client_charge_disbursement_category') THEN
    CREATE TYPE public.client_charge_disbursement_category AS ENUM (
      'comissao',
      'outros'
    );
  END IF;
END $$;

COMMENT ON TYPE public.client_charge_disbursement_category IS
  'recebimento: categoria de despesa na cobrança — comissao permite referral_partner_id.';

CREATE TABLE IF NOT EXISTS public.client_charge_disbursements (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_charge_id    uuid NOT NULL,
  client_id           uuid NOT NULL,
  category            public.client_charge_disbursement_category NOT NULL,
  amount              numeric(14, 2) NOT NULL,
  description         text,
  referral_partner_id uuid,
  paid_at             date,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_ccd_client_charge
    FOREIGN KEY (client_charge_id) REFERENCES public.client_charges (id) ON DELETE CASCADE,
  CONSTRAINT fk_ccd_client
    FOREIGN KEY (client_id) REFERENCES public.clients (id) ON DELETE CASCADE,
  CONSTRAINT fk_ccd_referral_partner
    FOREIGN KEY (referral_partner_id) REFERENCES public.referral_partners (id) ON DELETE SET NULL,
  CONSTRAINT chk_ccd_amount_positive CHECK (amount > 0),
  CONSTRAINT chk_ccd_outros_no_partner
    CHECK (
      category <> 'outros'::public.client_charge_disbursement_category
      OR referral_partner_id IS NULL
    )
);

CREATE INDEX IF NOT EXISTS idx_ccd_charge
  ON public.client_charge_disbursements (client_charge_id);

CREATE INDEX IF NOT EXISTS idx_ccd_partner_competence
  ON public.client_charge_disbursements (referral_partner_id, client_id)
  WHERE referral_partner_id IS NOT NULL;

COMMENT ON TABLE public.client_charge_disbursements IS
  'recebimento: despesa ao registrar pagamento do cliente. comissao com referral_partner_id alimenta portal do parceiro.';

COMMENT ON COLUMN public.client_charge_disbursements.paid_at IS
  'Data em que a DRYOS pagou ao parceiro; null = a receber pelo parceiro.';

DROP TRIGGER IF EXISTS set_client_charge_disbursements_updated_at ON public.client_charge_disbursements;
CREATE TRIGGER set_client_charge_disbursements_updated_at
  BEFORE UPDATE ON public.client_charge_disbursements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.client_charge_disbursements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ccd_admin_all ON public.client_charge_disbursements;
CREATE POLICY ccd_admin_all ON public.client_charge_disbursements
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS ccd_partner_self_select ON public.client_charge_disbursements;
CREATE POLICY ccd_partner_self_select ON public.client_charge_disbursements
  FOR SELECT TO authenticated
  USING (
    referral_partner_id IS NOT NULL
    AND referral_partner_id = public.current_referral_partner_id()
  );

NOTIFY pgrst, 'reload schema';