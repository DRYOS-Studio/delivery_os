-- Aplicar manualmente no Supabase após merge + env ZapSign na Vercel.
-- Reconciliação ZapSign a cada 10 minutos (mesmo padrão task-webhooks).

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

DO $deliveryos$
DECLARE
  v_job_name text := 'deliveryos_zapsign_reconcile';
  v_app_url text := 'https://delivery-os-phi.vercel.app/api/cron/zapsign-reconcile';
  v_cron_secret text;
  v_sql text;
BEGIN
  SELECT decrypted_secret INTO v_cron_secret
  FROM vault.decrypted_secrets
  WHERE name = 'deliveryos_cron_secret'
  LIMIT 1;

  IF v_cron_secret IS NULL OR btrim(v_cron_secret) = '' THEN
    RAISE EXCEPTION
      'Vault: crie o segredo deliveryos_cron_secret (mesmo valor que CRON_SECRET na Vercel) antes de executar este SQL.';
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