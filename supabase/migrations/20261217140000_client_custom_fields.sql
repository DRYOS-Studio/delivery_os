-- Campos personalizados do cadastro de Cliente (definições + valores por cliente).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'client_custom_field_type') THEN
    CREATE TYPE public.client_custom_field_type AS ENUM (
      'text',
      'long_text',
      'number',
      'currency',
      'date',
      'select',
      'multi_select',
      'url'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.client_custom_field_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  field_key text NOT NULL,
  label text NOT NULL,
  field_type public.client_custom_field_type NOT NULL,
  options jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  is_required boolean NOT NULL DEFAULT false,
  visible_to_members boolean NOT NULL DEFAULT false,
  show_in_registration boolean NOT NULL DEFAULT false,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_client_custom_field_definitions_key UNIQUE (field_key),
  CONSTRAINT chk_client_custom_field_definitions_key
    CHECK (field_key ~ '^[a-z][a-z0-9_]{0,63}$'),
  CONSTRAINT chk_client_custom_field_definitions_label
    CHECK (char_length(trim(label)) >= 1 AND char_length(label) <= 120),
  CONSTRAINT chk_client_custom_field_definitions_options_shape
    CHECK (
      options IS NULL
      OR (
        jsonb_typeof(options) = 'array'
        AND jsonb_array_length(options) >= 1
        AND jsonb_array_length(options) <= 100
      )
    )
);

COMMENT ON TABLE public.client_custom_field_definitions IS
  'cliente: catálogo de campos personalizados no cadastro. key e tipo imutáveis após criação; arquivar preserva valores.';

COMMENT ON COLUMN public.client_custom_field_definitions.field_key IS
  'Identificador estável snake_case (imutável).';

COMMENT ON COLUMN public.client_custom_field_definitions.options IS
  'Lista JSON de strings para select/multi_select; null nos demais tipos.';

CREATE INDEX IF NOT EXISTS idx_client_custom_field_definitions_active_sort
  ON public.client_custom_field_definitions (archived_at, sort_order, created_at);

CREATE TABLE IF NOT EXISTS public.client_custom_field_values (
  client_id uuid NOT NULL,
  field_definition_id uuid NOT NULL,
  value jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (client_id, field_definition_id),
  CONSTRAINT fk_client_custom_field_values_client
    FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE,
  CONSTRAINT fk_client_custom_field_values_definition
    FOREIGN KEY (field_definition_id)
    REFERENCES public.client_custom_field_definitions(id) ON DELETE RESTRICT
);

COMMENT ON TABLE public.client_custom_field_values IS
  'cliente: valores dos campos personalizados por cliente. JSON tipado conforme field_type.';

CREATE INDEX IF NOT EXISTS idx_client_custom_field_values_definition
  ON public.client_custom_field_values (field_definition_id);

DROP TRIGGER IF EXISTS set_client_custom_field_definitions_updated_at
  ON public.client_custom_field_definitions;
CREATE TRIGGER set_client_custom_field_definitions_updated_at
  BEFORE UPDATE ON public.client_custom_field_definitions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_client_custom_field_values_updated_at
  ON public.client_custom_field_values;
CREATE TRIGGER set_client_custom_field_values_updated_at
  BEFORE UPDATE ON public.client_custom_field_values
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.guard_client_custom_field_definition_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.field_key IS DISTINCT FROM NEW.field_key
     OR OLD.field_type IS DISTINCT FROM NEW.field_type THEN
    RAISE EXCEPTION 'field_key e field_type são imutáveis';
  END IF;
  IF NEW.field_type IN ('select', 'multi_select') THEN
    IF NEW.options IS NULL OR jsonb_typeof(NEW.options) <> 'array' THEN
      RAISE EXCEPTION 'select e multi_select exigem options';
    END IF;
  ELSE
    IF NEW.options IS NOT NULL THEN
      RAISE EXCEPTION 'options só é permitido em select e multi_select';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_client_custom_field_definition_immutable_trg
  ON public.client_custom_field_definitions;
CREATE TRIGGER guard_client_custom_field_definition_immutable_trg
  BEFORE INSERT OR UPDATE ON public.client_custom_field_definitions
  FOR EACH ROW EXECUTE FUNCTION public.guard_client_custom_field_definition_immutable();

CREATE OR REPLACE FUNCTION public.validate_client_custom_field_value()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  def public.client_custom_field_definitions%ROWTYPE;
  opt text;
  elem jsonb;
  arr_len int;
  i int;
BEGIN
  SELECT * INTO def
  FROM public.client_custom_field_definitions
  WHERE id = NEW.field_definition_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'definição de campo inexistente';
  END IF;

  CASE def.field_type
    WHEN 'text' THEN
      IF jsonb_typeof(NEW.value) <> 'string'
         OR char_length(trim(NEW.value #>> '{}')) < 1
         OR char_length(NEW.value #>> '{}') > 500 THEN
        RAISE EXCEPTION 'valor text inválido';
      END IF;
    WHEN 'long_text' THEN
      IF jsonb_typeof(NEW.value) <> 'string'
         OR char_length(trim(NEW.value #>> '{}')) < 1
         OR char_length(NEW.value #>> '{}') > 5000 THEN
        RAISE EXCEPTION 'valor long_text inválido';
      END IF;
    WHEN 'url' THEN
      IF jsonb_typeof(NEW.value) <> 'string'
         OR char_length(trim(NEW.value #>> '{}')) < 1
         OR char_length(NEW.value #>> '{}') > 500 THEN
        RAISE EXCEPTION 'valor url inválido';
      END IF;
    WHEN 'date' THEN
      IF jsonb_typeof(NEW.value) <> 'string'
         OR (NEW.value #>> '{}') !~ '^\d{4}-\d{2}-\d{2}$' THEN
        RAISE EXCEPTION 'valor date inválido (YYYY-MM-DD)';
      END IF;
    WHEN 'number' THEN
      IF jsonb_typeof(NEW.value) <> 'number' THEN
        RAISE EXCEPTION 'valor number inválido';
      END IF;
    WHEN 'currency' THEN
      IF jsonb_typeof(NEW.value) <> 'number' THEN
        RAISE EXCEPTION 'valor currency inválido';
      END IF;
    WHEN 'select' THEN
      IF jsonb_typeof(NEW.value) <> 'string' THEN
        RAISE EXCEPTION 'valor select inválido';
      END IF;
      opt := NEW.value #>> '{}';
      IF NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(def.options) AS o(v)
        WHERE o.v = opt
      ) THEN
        RAISE EXCEPTION 'opção select inválida';
      END IF;
    WHEN 'multi_select' THEN
      IF jsonb_typeof(NEW.value) <> 'array' THEN
        RAISE EXCEPTION 'valor multi_select inválido';
      END IF;
      arr_len := jsonb_array_length(NEW.value);
      IF arr_len < 1 OR arr_len > 50 THEN
        RAISE EXCEPTION 'multi_select deve ter 1–50 itens';
      END IF;
      FOR i IN 0 .. (arr_len - 1) LOOP
        elem := NEW.value -> i;
        IF jsonb_typeof(elem) <> 'string' THEN
          RAISE EXCEPTION 'multi_select: itens devem ser string';
        END IF;
        IF NOT EXISTS (
          SELECT 1
          FROM jsonb_array_elements_text(def.options) AS o(v)
          WHERE o.v = (elem #>> '{}')
        ) THEN
          RAISE EXCEPTION 'opção multi_select inválida: %', elem #>> '{}';
        END IF;
      END LOOP;
    ELSE
      RAISE EXCEPTION 'tipo de campo desconhecido';
  END CASE;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_client_custom_field_value_trg
  ON public.client_custom_field_values;
CREATE TRIGGER validate_client_custom_field_value_trg
  BEFORE INSERT OR UPDATE ON public.client_custom_field_values
  FOR EACH ROW EXECUTE FUNCTION public.validate_client_custom_field_value();

CREATE OR REPLACE FUNCTION public.client_custom_field_value_visible_to_member(
  p_field_definition_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.client_custom_field_definitions d
    WHERE d.id = p_field_definition_id
      AND d.archived_at IS NULL
      AND d.visible_to_members = true
  );
$$;

REVOKE ALL ON FUNCTION public.client_custom_field_value_visible_to_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.client_custom_field_value_visible_to_member(uuid) TO authenticated;

ALTER TABLE public.client_custom_field_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_custom_field_values ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS client_custom_field_definitions_admin_all
  ON public.client_custom_field_definitions;
CREATE POLICY client_custom_field_definitions_admin_all
  ON public.client_custom_field_definitions
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS client_custom_field_definitions_member_select
  ON public.client_custom_field_definitions;
CREATE POLICY client_custom_field_definitions_member_select
  ON public.client_custom_field_definitions
  FOR SELECT TO authenticated
  USING (
    archived_at IS NULL
    AND visible_to_members = true
  );

DROP POLICY IF EXISTS client_custom_field_values_admin_all
  ON public.client_custom_field_values;
CREATE POLICY client_custom_field_values_admin_all
  ON public.client_custom_field_values
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS client_custom_field_values_member_select
  ON public.client_custom_field_values;
CREATE POLICY client_custom_field_values_member_select
  ON public.client_custom_field_values
  FOR SELECT TO authenticated
  USING (
  public.client_custom_field_value_visible_to_member(field_definition_id)
  AND EXISTS (
    SELECT 1
    FROM public.operations o
    WHERE o.client_id = client_custom_field_values.client_id
      AND public.can_see_operation(o.id)
  )
  );

NOTIFY pgrst, 'reload schema';