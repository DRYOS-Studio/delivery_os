-- Site e perfis sociais do cliente (múltiplos por tipo). Membro lê; admin CRUD.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'client_web_profile_kind') THEN
    CREATE TYPE public.client_web_profile_kind AS ENUM (
      'website',
      'instagram',
      'tiktok',
      'google_business'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.client_web_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL,
  kind public.client_web_profile_kind NOT NULL,
  url text NOT NULL,
  label text,
  sort_order integer NOT NULL DEFAULT 0,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_client_web_profiles_client
    FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE,
  CONSTRAINT chk_client_web_profiles_url
    CHECK (char_length(trim(url)) > 0 AND char_length(url) <= 500),
  CONSTRAINT chk_client_web_profiles_label
    CHECK (label IS NULL OR (char_length(trim(label)) >= 1 AND char_length(trim(label)) <= 120))
);

CREATE INDEX IF NOT EXISTS idx_client_web_profiles_client
  ON public.client_web_profiles (client_id, kind, sort_order, created_at);

COMMENT ON TABLE public.client_web_profiles IS
  'cliente: site e perfis sociais (Instagram, TikTok, Google Meu Negócio). Múltiplos por kind.';

COMMENT ON COLUMN public.client_web_profiles.label IS
  'Rótulo opcional (ex.: Loja principal, perfil BR).';

DROP TRIGGER IF EXISTS set_client_web_profiles_updated_at ON public.client_web_profiles;
CREATE TRIGGER set_client_web_profiles_updated_at
  BEFORE UPDATE ON public.client_web_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.client_web_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS client_web_profiles_scoped_select ON public.client_web_profiles;
CREATE POLICY client_web_profiles_scoped_select ON public.client_web_profiles
  FOR SELECT TO authenticated
  USING (
    archived_at IS NULL
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.operations o
        WHERE o.client_id = client_web_profiles.client_id
          AND public.can_see_operation(o.id)
      )
    )
  );

DROP POLICY IF EXISTS client_web_profiles_admin_insert ON public.client_web_profiles;
CREATE POLICY client_web_profiles_admin_insert ON public.client_web_profiles
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS client_web_profiles_admin_update ON public.client_web_profiles;
CREATE POLICY client_web_profiles_admin_update ON public.client_web_profiles
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS client_web_profiles_admin_delete ON public.client_web_profiles;
CREATE POLICY client_web_profiles_admin_delete ON public.client_web_profiles
  FOR DELETE TO authenticated
  USING (public.is_admin());