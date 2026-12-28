-- Resumo consolidado de tarefas atrasadas (Zernio deliveryos_resumo_tarefas_atrasadas).

ALTER TABLE public.notifications_log
  DROP CONSTRAINT IF EXISTS check_notifications_log_event_type;

ALTER TABLE public.notifications_log
  ADD CONSTRAINT check_notifications_log_event_type
  CHECK (
    event_type IN (
      'frente_stale',
      'sla_breach',
      'daily_digest',
      'whatsapp_task_assigned',
      'whatsapp_task_charge',
      'whatsapp_task_overdue_summary'
    )
  );

ALTER TABLE public.notifications_log
  DROP CONSTRAINT IF EXISTS check_notifications_log_subject_kind;

ALTER TABLE public.notifications_log
  ADD CONSTRAINT check_notifications_log_subject_kind
  CHECK (
    subject_kind IN ('frente', 'sla_incident', 'daily_digest', 'task', 'person')
  );