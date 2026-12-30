-- Cópia manual: supabase/migrations/20261230180000_zapsign_client_contract_signature.sql
-- Aplicar no Supabase antes do deploy que usa assinatura ZapSign.

ALTER TABLE public.client_contracts
  ADD COLUMN IF NOT EXISTS zapsign_doc_token text,
  ADD COLUMN IF NOT EXISTS zapsign_env text,
  ADD COLUMN IF NOT EXISTS signature_status text,
  ADD COLUMN IF NOT EXISTS signature_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS signature_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS signature_last_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS signature_error text,
  ADD COLUMN IF NOT EXISTS signed_file_sha256 text,
  ADD COLUMN IF NOT EXISTS original_storage_path text;

ALTER TABLE public.client_contracts DROP CONSTRAINT IF EXISTS chk_client_contracts_zapsign_env;
ALTER TABLE public.client_contracts
  ADD CONSTRAINT chk_client_contracts_zapsign_env
  CHECK (zapsign_env IS NULL OR zapsign_env IN ('sandbox', 'production'));

ALTER TABLE public.client_contracts DROP CONSTRAINT IF EXISTS chk_client_contracts_signature_status;
ALTER TABLE public.client_contracts
  ADD CONSTRAINT chk_client_contracts_signature_status
  CHECK (
    signature_status IS NULL
    OR signature_status IN (
      'not_sent',
      'sending',
      'pending',
      'partially_signed',
      'signed_pending_file',
      'signed',
      'refused',
      'cancelled',
      'deleted',
      'expired',
      'error'
    )
  );

COMMENT ON COLUMN public.client_contracts.zapsign_doc_token IS
  'contrato: token do documento na ZapSign; write-once por envio ativo.';
COMMENT ON COLUMN public.client_contracts.zapsign_env IS
  'contrato: sandbox ou production conforme env no envio.';
COMMENT ON COLUMN public.client_contracts.signature_status IS
  'contrato: estado da assinatura ZapSign (paralelo ao status comercial).';
COMMENT ON COLUMN public.client_contracts.original_storage_path IS
  'contrato: PDF aprovado antes de trocar pelo assinado na Storage.';

CREATE UNIQUE INDEX IF NOT EXISTS uq_client_contracts_zapsign_doc_token
  ON public.client_contracts (zapsign_doc_token)
  WHERE zapsign_doc_token IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.client_contract_signers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL,
  zapsign_signer_token text NOT NULL,
  role text NOT NULL,
  name text NOT NULL,
  email text,
  sign_url text NOT NULL,
  status text NOT NULL DEFAULT 'new',
  signed_at timestamptz,
  order_group int,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_client_contract_signers_contract
    FOREIGN KEY (contract_id) REFERENCES public.client_contracts (id) ON DELETE CASCADE,
  CONSTRAINT chk_client_contract_signers_role
    CHECK (role IN ('dryos', 'client')),
  CONSTRAINT uq_client_contract_signers_signer_token UNIQUE (zapsign_signer_token)
);

COMMENT ON TABLE public.client_contract_signers IS
  'contrato: signatários ZapSign (links e status). Somente admin.';

CREATE INDEX IF NOT EXISTS idx_client_contract_signers_contract
  ON public.client_contract_signers (contract_id);

CREATE TABLE IF NOT EXISTS public.zapsign_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_token text NOT NULL,
  event_type text NOT NULL,
  signer_token text,
  dedupe_key text NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL,
  error_message text,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_zapsign_webhook_events_dedupe UNIQUE (dedupe_key),
  CONSTRAINT chk_zapsign_webhook_events_status
    CHECK (status IN ('processed', 'ignored', 'error'))
);

COMMENT ON TABLE public.zapsign_webhook_events IS
  'integracao: log idempotente de webhooks ZapSign. Escrita via service_role.';

ALTER TABLE public.client_contract_signers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zapsign_webhook_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS client_contract_signers_admin_all ON public.client_contract_signers;
CREATE POLICY client_contract_signers_admin_all ON public.client_contract_signers
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS zapsign_webhook_events_admin_select ON public.zapsign_webhook_events;
CREATE POLICY zapsign_webhook_events_admin_select ON public.zapsign_webhook_events
  FOR SELECT TO authenticated
  USING (public.is_admin());

REVOKE ALL ON TABLE public.client_contract_signers FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.zapsign_webhook_events FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.client_contract_signers TO authenticated;
GRANT SELECT ON TABLE public.zapsign_webhook_events TO authenticated;

NOTIFY pgrst, 'reload schema';