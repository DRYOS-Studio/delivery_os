-- Aplicar manualmente no Supabase DEPOIS do deploy da nova tentativa de envios (PR #297).
-- O job 'deliveryos_daily_notifications' já existe em produção, criado por
-- 20261231110000_daily_notifications_pg_cron.sql às 11:00 UTC. Aqui muda só o horário:
-- a cada 30 min das 11:00 às 22:30 UTC (08:00 às 19:30 BRT). URL e segredo ficam como estão.
-- Cada alerta e o resumo continuam saindo uma vez por dia; as demais execuções tentam o que falhou.
-- Idempotente. Desfazer: mesmo bloco com '0 11 * * *'.

DO $deliveryos$
DECLARE
  v_job_id bigint;
BEGIN
  SELECT jobid INTO v_job_id
  FROM cron.job
  WHERE jobname = 'deliveryos_daily_notifications';

  IF v_job_id IS NULL THEN
    RAISE EXCEPTION
      'Job deliveryos_daily_notifications não existe: aplique antes 20261231110000_daily_notifications_pg_cron.sql.';
  END IF;

  PERFORM cron.alter_job(job_id := v_job_id, schedule := '*/30 11-22 * * *');
END;
$deliveryos$;
