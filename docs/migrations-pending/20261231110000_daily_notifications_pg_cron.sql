-- Aplicar manualmente no Supabase SÓ depois que https://app.dryos.studio estiver no ar.
-- Substitui o cron do vercel.json: todo dia às 11:00 UTC (08:00 BRT), via pg_net.
-- ⚠️ A primeira execução envia alertas e resumo reais aos webhooks configurados.
-- Idempotente: remove o job anterior pelo nome antes de agendar.
-- Desfazer: SELECT cron.unschedule('deliveryos_daily_notifications');

-- Pré-requisitos (Dashboard → Database → Extensions): pg_cron, pg_net, vault.
--
-- Vault (Settings → Vault ou SQL):
--   SELECT vault.create_secret('<CRON_SECRET>', 'deliveryos_cron_secret', 'Bearer para /api/cron/notifications');
-- Use o mesmo valor da env CRON_SECRET no Amplify.
-- Se o segredo já existe (o job de task-webhooks usa o mesmo), não recrie: confira o valor.

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

DO $deliveryos$
DECLARE
  v_job_name text := 'deliveryos_daily_notifications';
  v_app_url text := 'https://app.dryos.studio/api/cron/notifications';
  v_cron_secret text;
  v_sql text;
BEGIN
  SELECT decrypted_secret INTO v_cron_secret
  FROM vault.decrypted_secrets
  WHERE name = 'deliveryos_cron_secret'
  LIMIT 1;

  IF v_cron_secret IS NULL OR btrim(v_cron_secret) = '' THEN
    RAISE EXCEPTION
      'Vault: crie o segredo deliveryos_cron_secret (mesmo valor que CRON_SECRET no Amplify) antes de executar este SQL. Ex.: SELECT vault.create_secret(''<CRON_SECRET>'', ''deliveryos_cron_secret'', ''Bearer para /api/cron/notifications'');';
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
      timeout_milliseconds := 60000
    );
  $cmd$, v_app_url);

  PERFORM cron.schedule(v_job_name, '0 11 * * *', v_sql);
END;
$deliveryos$;
