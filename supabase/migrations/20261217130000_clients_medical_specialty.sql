-- Especialidade médica opcional no cadastro de cliente (visível a membros; não é contato sensível).

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS medical_specialty text;

COMMENT ON COLUMN public.clients.medical_specialty IS
  'cliente: especialidade médica opcional (ex. Dermatologia). Visível a membros; não é dado sensível.';

ALTER TABLE public.clients
  DROP CONSTRAINT IF EXISTS chk_clients_medical_specialty_length;

ALTER TABLE public.clients
  ADD CONSTRAINT chk_clients_medical_specialty_length
  CHECK (
    medical_specialty IS NULL
    OR (
      char_length(trim(medical_specialty)) >= 1
      AND char_length(medical_specialty) <= 120
    )
  );