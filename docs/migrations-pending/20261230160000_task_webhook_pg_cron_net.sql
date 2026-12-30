-- Aplicar manualmente no Supabase **após** merge + migration 20261230150000.
-- Rede de segurança: pg_cron chama o dispatcher a cada 10 minutos via pg_net.
-- Idempotente: remove o job anterior pelo nome antes de agendar.

-- Pré-requisitos (Dashboard → Database → Extensions): pg_cron, pg_net, vault.
--
-- Vault (Settings → Vault ou SQL):
--   SELECT vault.create_secret('<CRON_SECRET>', 'deliveryos_cron_secret', 'Bearer para /api/cron/task-webhooks');
-- Use o mesmo valor da env CRON_SECRET na Vercel.

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

DO $deliveryos$
DECLARE
  v_job_name text := 'deliveryos_task_webhook_dispatch';
  v_app_url text := 'https://delivery-os-phi.vercel.app/api/cron/task-webhooks';
  v_cron_secret text;
  v_sql text;
BEGIN
  SELECT decrypted_secret INTO v_cron_secret
  FROM vault.decrypted_secrets
  WHERE name = 'deliveryos_cron_secret'
  LIMIT 1;

  IF v_cron_secret IS NULL OR btrim(v_cron_secret) = '' THEN
    RAISE EXCEPTION
      'Vault: crie o segredo deliveryos_cron_secret (mesmo valor que CRON_SECRET na Vercel) antes de executar este SQL. Ex.: SELECT vault.create_secret(''<CRON_SECRET>'', ''deliveryos_cron_secret'', ''Bearer para /api/cron/task-webhooks'');';
  END IF;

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

  PERFORM cron.schedule(v_job_name, '*/10 * * * *', v_sql);
END;
$deliveryos$;

COMMENT ON EXTENSION pg_cron IS 'usado por deliveryos_task_webhook_dispatch — ver docs/migrations-pending/20261230160000_task_webhook_pg_cron_net.sql';