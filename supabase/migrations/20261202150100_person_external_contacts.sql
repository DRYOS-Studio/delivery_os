-- E-mail/telefone de pessoas externas fora de persons: membro não lê via RLS.

CREATE TABLE IF NOT EXISTS public.person_external_contacts (
  person_id uuid PRIMARY KEY,
  email text,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_person_external_contacts_person
    FOREIGN KEY (person_id) REFERENCES public.persons(id) ON DELETE CASCADE,
  CONSTRAINT chk_person_external_contacts_email
    CHECK (email IS NULL OR email LIKE '%_@_%.%')
);

COMMENT ON TABLE public.person_external_contacts IS
  'pessoa: contatos de pessoas kind=external. Leitura só admin.';

DROP TRIGGER IF EXISTS set_person_external_contacts_updated_at ON public.person_external_contacts;
CREATE TRIGGER set_person_external_contacts_updated_at
  BEFORE UPDATE ON public.person_external_contacts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.person_external_contacts (person_id, email, phone)
SELECT p.id, NULLIF(trim(p.email), ''), NULL
FROM public.persons p
WHERE p.kind = 'external'
  AND p.email IS NOT NULL
  AND trim(p.email) <> ''
ON CONFLICT (person_id) DO NOTHING;

UPDATE public.persons p
SET email = NULL
WHERE p.kind = 'external'
  AND p.email IS NOT NULL;

CREATE OR REPLACE FUNCTION public.trg_persons_clear_external_email()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.kind = 'external' AND NEW.email IS NOT NULL THEN
  NEW.email := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_persons_clear_external_email_bi ON public.persons;
CREATE TRIGGER trg_persons_clear_external_email_bi
  BEFORE INSERT OR UPDATE ON public.persons
  FOR EACH ROW EXECUTE FUNCTION public.trg_persons_clear_external_email();

ALTER TABLE public.person_external_contacts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS person_external_contacts_admin_select ON public.person_external_contacts;
CREATE POLICY person_external_contacts_admin_select ON public.person_external_contacts
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS person_external_contacts_admin_insert ON public.person_external_contacts;
CREATE POLICY person_external_contacts_admin_insert ON public.person_external_contacts
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS person_external_contacts_admin_update ON public.person_external_contacts;
CREATE POLICY person_external_contacts_admin_update ON public.person_external_contacts
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS person_external_contacts_admin_delete ON public.person_external_contacts;
CREATE POLICY person_external_contacts_admin_delete ON public.person_external_contacts
  FOR DELETE TO authenticated
  USING (public.is_admin());