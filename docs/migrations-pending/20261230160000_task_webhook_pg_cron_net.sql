-- Aplicar manualmente no Supabase (após migration 20261230150000 e segredo no Vault).
-- Rede de segurança: pg_cron chama o dispatcher a cada 2 minutos via pg_net.
-- Idempotente: remove o job anterior pelo nome antes de agendar.

-- Pré-requisitos (Dashboard → Database → Extensions): pg_cron, pg_net, vault.
--
-- Vault (Settings → Vault ou SQL):
--   SELECT vault.create_secret('<CRON_SECRET>', 'deliveryos_cron_secret', 'Bearer para /api/cron/task-webhooks');
-- Substitua <CRON_SECRET> pelo mesmo valor da env CRON_SECRET na Vercel.
--
-- URL base do app (produção):
--   https://<seu-dominio-delivery>.vercel.app/api/cron/task-webhooks

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

DO $deliveryos$
DECLARE
  v_job_name text := 'deliveryos_task_webhook_dispatch';
  v_app_url text := 'https://SEU_DOMINIO.vercel.app/api/cron/task-webhooks';
  v_sql text;
BEGIN
  PERFORM cron.unschedule(jobid)
  FROM cron.job
  WHERE jobname = v_job_name;

  v_sql := format($cmd$
    SELECT net.http_get(
      url := %L,
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || (
          SELECT decrypted_secret
          FROM vault.decrypted_secrets
          WHERE name = 'deliveryos_cron_secret'
          LIMIT 1
        )
      ),
      timeout_milliseconds := 15000
    );
  $cmd$, v_app_url);

  PERFORM cron.schedule(v_job_name, '*/2 * * * *', v_sql);
END;
$deliveryos$;

COMMENT ON EXTENSION pg_cron IS 'usado por deliveryos_task_webhook_dispatch — ver docs/migrations-pending/20261230160000_task_webhook_pg_cron_net.sql';