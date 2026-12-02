-- Contatos e documentos do cliente fora da tabela pública: SELECT só admin (RLS).
-- Backfill + remove colunas sensíveis de public.clients para membro não receber via PostgREST.

CREATE TABLE IF NOT EXISTS public.client_sensitive_contacts (
  client_id uuid PRIMARY KEY,
  cnpj text,
  cpf text,
  inscricao_estadual text,
  formal_email text,
  primary_contact_name text,
  primary_contact_email text,
  primary_contact_phone text,
  focal_point_name text,
  focal_point_email text,
  focal_point_phone text,
  financial_contact_name text,
  financial_contact_email text,
  financial_contact_phone text,
  legal_representative_cpf text,
  legal_representative_email text,
  address_street text,
  address_number text,
  address_complement text,
  address_district text,
  address_city text,
  address_state text,
  address_zip text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_client_sensitive_contacts_client
    FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE,
  CONSTRAINT chk_csc_cnpj_length
    CHECK (cnpj IS NULL OR char_length(cnpj) = 14),
  CONSTRAINT chk_csc_cpf_length
    CHECK (cpf IS NULL OR char_length(cpf) = 11),
  CONSTRAINT chk_csc_address_state
    CHECK (address_state IS NULL OR char_length(address_state) = 2),
  CONSTRAINT chk_csc_address_zip
    CHECK (address_zip IS NULL OR char_length(address_zip) = 8),
  CONSTRAINT chk_csc_primary_contact_email
    CHECK (primary_contact_email IS NULL OR primary_contact_email LIKE '%_@_%.%')
);

COMMENT ON TABLE public.client_sensitive_contacts IS
  'cliente: CPF/CNPJ, endereço e contatos. Leitura só admin; membro vê apenas public.clients.';

DROP TRIGGER IF EXISTS set_client_sensitive_contacts_updated_at ON public.client_sensitive_contacts;
CREATE TRIGGER set_client_sensitive_contacts_updated_at
  BEFORE UPDATE ON public.client_sensitive_contacts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.client_sensitive_contacts (
  client_id,
  cnpj,
  cpf,
  inscricao_estadual,
  formal_email,
  primary_contact_name,
  primary_contact_email,
  primary_contact_phone,
  focal_point_name,
  focal_point_email,
  focal_point_phone,
  financial_contact_name,
  financial_contact_email,
  financial_contact_phone,
  legal_representative_cpf,
  legal_representative_email,
  address_street,
  address_number,
  address_complement,
  address_district,
  address_city,
  address_state,
  address_zip
)
SELECT
  c.id,
  c.cnpj,
  c.cpf,
  c.inscricao_estadual,
  c.formal_email,
  c.primary_contact_name,
  c.primary_contact_email,
  c.primary_contact_phone,
  c.focal_point_name,
  c.focal_point_email,
  c.focal_point_phone,
  c.financial_contact_name,
  c.financial_contact_email,
  c.financial_contact_phone,
  c.legal_representative_cpf,
  c.legal_representative_email,
  c.address_street,
  c.address_number,
  c.address_complement,
  c.address_district,
  c.address_city,
  c.address_state,
  c.address_zip
FROM public.clients c
ON CONFLICT (client_id) DO NOTHING;

ALTER TABLE public.clients
  DROP COLUMN IF EXISTS cnpj,
  DROP COLUMN IF EXISTS cpf,
  DROP COLUMN IF EXISTS inscricao_estadual,
  DROP COLUMN IF EXISTS formal_email,
  DROP COLUMN IF EXISTS primary_contact_name,
  DROP COLUMN IF EXISTS primary_contact_email,
  DROP COLUMN IF EXISTS primary_contact_phone,
  DROP COLUMN IF EXISTS focal_point_name,
  DROP COLUMN IF EXISTS focal_point_email,
  DROP COLUMN IF EXISTS focal_point_phone,
  DROP COLUMN IF EXISTS financial_contact_name,
  DROP COLUMN IF EXISTS financial_contact_email,
  DROP COLUMN IF EXISTS financial_contact_phone,
  DROP COLUMN IF EXISTS legal_representative_cpf,
  DROP COLUMN IF EXISTS legal_representative_email,
  DROP COLUMN IF EXISTS address_street,
  DROP COLUMN IF EXISTS address_number,
  DROP COLUMN IF EXISTS address_complement,
  DROP COLUMN IF EXISTS address_district,
  DROP COLUMN IF EXISTS address_city,
  DROP COLUMN IF EXISTS address_state,
  DROP COLUMN IF EXISTS address_zip;

ALTER TABLE public.client_sensitive_contacts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS client_sensitive_contacts_admin_select ON public.client_sensitive_contacts;
CREATE POLICY client_sensitive_contacts_admin_select ON public.client_sensitive_contacts
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS client_sensitive_contacts_admin_insert ON public.client_sensitive_contacts;
CREATE POLICY client_sensitive_contacts_admin_insert ON public.client_sensitive_contacts
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS client_sensitive_contacts_admin_update ON public.client_sensitive_contacts;
CREATE POLICY client_sensitive_contacts_admin_update ON public.client_sensitive_contacts
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS client_sensitive_contacts_admin_delete ON public.client_sensitive_contacts;
CREATE POLICY client_sensitive_contacts_admin_delete ON public.client_sensitive_contacts
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- Activity: contatos sensíveis saíram de clients
CREATE OR REPLACE FUNCTION public.trg_log_activity_clients()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_activity_event_system(
      'client', NEW.id, NULL, NEW.id,
      'created', NULL, NULL,
      jsonb_build_object('name', NEW.name, 'slug', NEW.slug),
      '{}'::jsonb
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.name IS DISTINCT FROM OLD.name THEN
      PERFORM public.log_activity_event_system(
        'client', NEW.id, NULL, NEW.id,
        'updated', 'name', to_jsonb(OLD.name), to_jsonb(NEW.name), '{}'::jsonb
      );
    END IF;
    IF NEW.slug IS DISTINCT FROM OLD.slug THEN
      PERFORM public.log_activity_event_system(
        'client', NEW.id, NULL, NEW.id,
        'updated', 'slug', to_jsonb(OLD.slug), to_jsonb(NEW.slug), '{}'::jsonb
      );
    END IF;
    IF NEW.notes IS DISTINCT FROM OLD.notes THEN
      PERFORM public.log_activity_event_system(
        'client', NEW.id, NULL, NEW.id,
        'updated', 'notes', to_jsonb(OLD.notes), to_jsonb(NEW.notes), '{}'::jsonb
      );
    END IF;
    IF NEW.legal_name IS DISTINCT FROM OLD.legal_name THEN
      PERFORM public.log_activity_event_system(
        'client', NEW.id, NULL, NEW.id,
        'updated', 'legal_name', to_jsonb(OLD.legal_name), to_jsonb(NEW.legal_name), '{}'::jsonb
      );
    END IF;
    IF NEW.journey_status IS DISTINCT FROM OLD.journey_status THEN
      PERFORM public.log_activity_event_system(
        'client', NEW.id, NULL, NEW.id,
        'updated', 'journey_status', to_jsonb(OLD.journey_status::text), to_jsonb(NEW.journey_status::text), '{}'::jsonb
      );
    END IF;
    IF NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
      PERFORM public.log_activity_event_system(
        'client', NEW.id, NULL, NEW.id,
        'updated', 'archived_at', to_jsonb(OLD.archived_at), to_jsonb(NEW.archived_at), '{}'::jsonb
      );
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_log_activity_client_sensitive_contacts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_client_id uuid;
BEGIN
  v_client_id := COALESCE(NEW.client_id, OLD.client_id);
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_activity_event_system(
      'client', v_client_id, NULL, v_client_id,
      'updated', 'sensitive_contacts', NULL::jsonb,
      jsonb_build_object('initialized', true), '{}'::jsonb
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.cnpj IS DISTINCT FROM OLD.cnpj THEN
      PERFORM public.log_activity_event_system(
        'client', v_client_id, NULL, v_client_id,
        'updated', 'cnpj', to_jsonb(OLD.cnpj), to_jsonb(NEW.cnpj), '{}'::jsonb
      );
    END IF;
    IF NEW.primary_contact_name IS DISTINCT FROM OLD.primary_contact_name THEN
      PERFORM public.log_activity_event_system(
        'client', v_client_id, NULL, v_client_id,
        'updated', 'primary_contact_name', to_jsonb(OLD.primary_contact_name), to_jsonb(NEW.primary_contact_name), '{}'::jsonb
      );
    END IF;
    IF NEW.primary_contact_email IS DISTINCT FROM OLD.primary_contact_email THEN
      PERFORM public.log_activity_event_system(
        'client', v_client_id, NULL, v_client_id,
        'updated', 'primary_contact_email', to_jsonb(OLD.primary_contact_email), to_jsonb(NEW.primary_contact_email), '{}'::jsonb
      );
    END IF;
    RETURN NEW;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_activity_client_sensitive_contacts_aiud ON public.client_sensitive_contacts;
CREATE TRIGGER trg_activity_client_sensitive_contacts_aiud
  AFTER INSERT OR UPDATE ON public.client_sensitive_contacts
  FOR EACH ROW EXECUTE FUNCTION public.trg_log_activity_client_sensitive_contacts();