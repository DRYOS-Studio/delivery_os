-- integration: Google Calendar por usuário (OAuth + sync de reuniões no calendário do criador).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'google_calendar_sync_status') THEN
    CREATE TYPE public.google_calendar_sync_status AS ENUM (
      'synced',
      'pending',
      'failed',
      'skipped'
    );
  END IF;
END $$;

-- Reescrita segura: nada em produção ainda (substitui modelo singleton anterior).
DROP TABLE IF EXISTS public.google_calendar_connections CASCADE;

CREATE TABLE public.google_calendar_connections (
  user_id uuid PRIMARY KEY
    CONSTRAINT fk_google_calendar_connections_user
    REFERENCES auth.users(id) ON DELETE CASCADE,
  account_email text NOT NULL,
  calendar_id text NOT NULL DEFAULT 'primary',
  calendar_summary text,
  access_token_ciphertext text NOT NULL,
  refresh_token_ciphertext text NOT NULL,
  access_token_key_version integer NOT NULL DEFAULT 1,
  refresh_token_key_version integer NOT NULL DEFAULT 1,
  token_expires_at timestamptz NOT NULL,
  scopes text NOT NULL DEFAULT 'openid email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_google_calendar_connections_email_len
    CHECK (char_length(trim(account_email)) >= 3)
);

COMMENT ON TABLE public.google_calendar_connections IS
  'integration: OAuth Google Calendar por usuário autenticado. Tokens cifrados; RLS restringe a auth.uid(); leitura de ciphertext só server-side.';

COMMENT ON COLUMN public.google_calendar_connections.access_token_ciphertext IS
  'Access token OAuth cifrado (AES-GCM, VAULT_ENCRYPTION_KEY). Nunca expor ao cliente.';

DROP TRIGGER IF EXISTS set_google_calendar_connections_updated_at ON public.google_calendar_connections;
CREATE TRIGGER set_google_calendar_connections_updated_at
  BEFORE UPDATE ON public.google_calendar_connections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.google_calendar_connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS google_calendar_connections_own_row ON public.google_calendar_connections;
CREATE POLICY google_calendar_connections_own_row ON public.google_calendar_connections
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ── meetings: metadados Google Calendar ──
ALTER TABLE public.meetings
  ADD COLUMN IF NOT EXISTS google_event_id text,
  ADD COLUMN IF NOT EXISTS google_event_html_link text,
  ADD COLUMN IF NOT EXISTS google_meet_link text,
  ADD COLUMN IF NOT EXISTS google_calendar_sync_status public.google_calendar_sync_status,
  ADD COLUMN IF NOT EXISTS google_calendar_sync_error text,
  ADD COLUMN IF NOT EXISTS google_calendar_send_invites boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS google_calendar_creator_user_id uuid
    CONSTRAINT fk_meetings_google_calendar_creator
    REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.meetings
  ALTER COLUMN google_calendar_send_invites SET DEFAULT false;

COMMENT ON COLUMN public.meetings.google_calendar_creator_user_id IS
  'Usuário cujo Google Calendar recebe o evento; imutável após primeira sync.';
COMMENT ON COLUMN public.meetings.google_event_id IS
  'ID do evento no Google Calendar do criador. Null se sem sync.';
COMMENT ON COLUMN public.meetings.google_calendar_sync_status IS
  'Última tentativa de sync: synced, pending, failed, skipped.';
COMMENT ON COLUMN public.meetings.google_calendar_send_invites IS
  'Se o criador pediu convites Google aos participantes (sendUpdates); default false.';