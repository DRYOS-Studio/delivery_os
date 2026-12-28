-- WhatsApp em persons (E.164) + audit de disparos Zernio em notifications_log.

ALTER TABLE public.persons
  ADD COLUMN IF NOT EXISTS whatsapp text;

COMMENT ON COLUMN public.persons.whatsapp IS
  'pessoa: WhatsApp em E.164 (+DDI…) para notificações Utility. Opcional.';

UPDATE public.persons p
SET whatsapp = '+' || regexp_replace(trim(pec.phone), '[^0-9]', '', 'g')
FROM public.person_external_contacts pec
WHERE p.id = pec.person_id
  AND p.whatsapp IS NULL
  AND pec.phone IS NOT NULL
  AND length(regexp_replace(trim(pec.phone), '[^0-9]', '', 'g')) >= 10;

ALTER TABLE public.persons
  DROP CONSTRAINT IF EXISTS chk_persons_whatsapp_e164;

ALTER TABLE public.persons
  ADD CONSTRAINT chk_persons_whatsapp_e164
  CHECK (
    whatsapp IS NULL
    OR whatsapp ~ '^\+[1-9][0-9]{7,14}$'
  );

-- Amplia notifications_log para WhatsApp (audit; não passa pelo dispatcher n8n).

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
      'whatsapp_task_charge'
    )
  );

ALTER TABLE public.notifications_log
  DROP CONSTRAINT IF EXISTS check_notifications_log_subject_kind;

ALTER TABLE public.notifications_log
  ADD CONSTRAINT check_notifications_log_subject_kind
  CHECK (
    subject_kind IN ('frente', 'sla_incident', 'daily_digest', 'task')
  );

ALTER TABLE public.notifications_log
  DROP CONSTRAINT IF EXISTS check_notifications_log_digest_operation;

ALTER TABLE public.notifications_log
  ADD CONSTRAINT check_notifications_log_digest_operation
  CHECK (
    (event_type = 'daily_digest' AND operation_id IS NULL)
    OR (event_type <> 'daily_digest' AND operation_id IS NOT NULL)
  );

COMMENT ON TABLE public.notifications_log IS
  'notificação: audit de disparos outbound (n8n webhook e WhatsApp Zernio). Dedup por índice.';