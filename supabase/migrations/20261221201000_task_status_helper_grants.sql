-- Helpers SQL do catálogo de status (20261218193000): SECURITY INVOKER, sem GRANT na migration original.
-- O trigger manage_task_completed_at chama task_status_is_done em todo INSERT/UPDATE de tasks.status;
-- com default privileges de 20260611040158, authenticated não tinha EXECUTE → updates de status falham.
-- Trigger functions não precisam de grant; helpers invocados dentro do trigger sim (comentário na migration de hardening).

GRANT EXECUTE ON FUNCTION public.task_status_is_done(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.task_status_is_open(text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';