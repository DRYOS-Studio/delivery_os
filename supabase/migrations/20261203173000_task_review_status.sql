-- DRY-293: aplicar/confirmar commit desta migration ANTES da próxima.
-- ADD VALUE não pode ser usado na mesma transação antes do commit.
ALTER TYPE public.task_status ADD VALUE IF NOT EXISTS 'review';
NOTIFY pgrst, 'reload schema';
