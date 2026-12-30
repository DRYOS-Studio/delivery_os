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

CREATE TABLE IF NOT EXISTS public.google_calendar_connections (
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
  reconnect_required_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_google_calendar_connections_email_len
    CHECK (char_length(trim(account_email)) >= 3)
);

ALTER TABLE public.google_calendar_connections
  ADD COLUMN IF NOT EXISTS reconnect_required_at timestamptz;

COMMENT ON TABLE public.google_calendar_connections IS
  'integration: OAuth Google Calendar por usuário autenticado. Tokens cifrados; RLS restringe a auth.uid(); leitura de ciphertext só server-side.';

COMMENT ON COLUMN public.google_calendar_connections.access_token_ciphertext IS
  'Access token OAuth cifrado (AES-GCM, VAULT_ENCRYPTION_KEY). Nunca expor ao cliente.';

COMMENT ON COLUMN public.google_calendar_connections.reconnect_required_at IS
  'Quando preenchido, UI pede reconexão Google (ex.: evento órfão após revogação).';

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

-- Eventos órfãos no Google (cancel não possível)
CREATE TABLE IF NOT EXISTS public.google_calendar_orphan_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL,
  operation_id uuid NOT NULL
    CONSTRAINT fk_google_calendar_orphan_events_operation
    REFERENCES public.operations(id) ON DELETE CASCADE,
  google_event_id text NOT NULL,
  creator_user_id uuid
    CONSTRAINT fk_google_calendar_orphan_events_creator
    REFERENCES auth.users(id) ON DELETE SET NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.google_calendar_orphan_events IS
  'integration: eventos Google não cancelados ao excluir reunião no Delivery; auditoria admin.';

ALTER TABLE public.google_calendar_orphan_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS google_calendar_orphan_events_admin_select ON public.google_calendar_orphan_events;
CREATE POLICY google_calendar_orphan_events_admin_select ON public.google_calendar_orphan_events
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- ── meetings: metadados Google Calendar ──
ALTER TABLE public.meetings
  ADD COLUMN IF NOT EXISTS google_event_id text,
  ADD COLUMN IF NOT EXISTS google_event_html_link text,
  ADD COLUMN IF NOT EXISTS google_meet_link text,
  ADD COLUMN IF NOT EXISTS google_calendar_sync_status public.google_calendar_sync_status,
  ADD COLUMN IF NOT EXISTS google_calendar_sync_error text,
  ADD COLUMN IF NOT EXISTS google_calendar_send_invites boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS google_calendar_creator_user_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_meetings_google_calendar_creator'
  ) THEN
    ALTER TABLE public.meetings
      ADD CONSTRAINT fk_meetings_google_calendar_creator
      FOREIGN KEY (google_calendar_creator_user_id)
      REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
END $$;

ALTER TABLE public.meetings
  ALTER COLUMN google_calendar_send_invites SET DEFAULT false;

COMMENT ON COLUMN public.meetings.google_calendar_creator_user_id IS
  'Usuário cujo Google Calendar recebe o evento; write-once via service_role após primeira sync.';
COMMENT ON COLUMN public.meetings.google_event_id IS
  'ID do evento no Google Calendar do criador. Null se sem sync.';
COMMENT ON COLUMN public.meetings.google_calendar_sync_status IS
  'Última tentativa de sync: synced, pending, failed, skipped.';
COMMENT ON COLUMN public.meetings.google_calendar_send_invites IS
  'Se o criador pediu convites Google aos participantes (sendUpdates); default false; só service_role grava.';

CREATE OR REPLACE FUNCTION public.meetings_reject_client_google_calendar_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  privileged boolean := COALESCE(auth.role(), '') = 'service_role';
BEGIN
  IF TG_OP = 'UPDATE'
    AND OLD.google_calendar_creator_user_id IS NOT NULL
    AND NEW.google_calendar_creator_user_id IS DISTINCT FROM OLD.google_calendar_creator_user_id
  THEN
    RAISE EXCEPTION 'google_calendar_creator_immutable';
  END IF;

  IF privileged THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.google_event_id IS NOT NULL
      OR NEW.google_event_html_link IS NOT NULL
      OR NEW.google_meet_link IS NOT NULL
      OR NEW.google_calendar_sync_status IS NOT NULL
      OR NEW.google_calendar_sync_error IS NOT NULL
      OR NEW.google_calendar_creator_user_id IS NOT NULL
      OR NEW.google_calendar_send_invites IS DISTINCT FROM false
    THEN
      RAISE EXCEPTION 'google_calendar_fields_readonly';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.google_event_id IS DISTINCT FROM OLD.google_event_id
    OR NEW.google_event_html_link IS DISTINCT FROM OLD.google_event_html_link
    OR NEW.google_meet_link IS DISTINCT FROM OLD.google_meet_link
    OR NEW.google_calendar_sync_status IS DISTINCT FROM OLD.google_calendar_sync_status
    OR NEW.google_calendar_sync_error IS DISTINCT FROM OLD.google_calendar_sync_error
    OR NEW.google_calendar_creator_user_id IS DISTINCT FROM OLD.google_calendar_creator_user_id
    OR NEW.google_calendar_send_invites IS DISTINCT FROM OLD.google_calendar_send_invites
  THEN
    RAISE EXCEPTION 'google_calendar_fields_readonly';
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.meetings_reject_client_google_calendar_write() IS
  'meetings: colunas google_* só mutáveis via service_role (sync server). Criador write-once.';

DROP TRIGGER IF EXISTS trg_meetings_protect_google_calendar ON public.meetings;
CREATE TRIGGER trg_meetings_protect_google_calendar
  BEFORE INSERT OR UPDATE ON public.meetings
  FOR EACH ROW
  EXECUTE FUNCTION public.meetings_reject_client_google_calendar_write();