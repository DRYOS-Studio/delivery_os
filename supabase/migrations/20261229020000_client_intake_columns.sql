-- Cliente: pausa de cronograma (D0) e data de onboarding gravada na aplicação do modelo.

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS intake_hold_reason text,
  ADD COLUMN IF NOT EXISTS intake_held_at timestamptz,
  ADD COLUMN IF NOT EXISTS onboarding_d0 date;

COMMENT ON COLUMN public.clients.intake_hold_reason IS
  'entrada: motivo em texto simples quando o setup aguarda cronograma ou D0.';
COMMENT ON COLUMN public.clients.intake_held_at IS
  'entrada: instante em que o cliente entrou em aguardando cronograma ou D0.';
COMMENT ON COLUMN public.clients.onboarding_d0 IS
  'entrada: D0 usado na aplicação do modelo de entrada (data civil).';

CREATE OR REPLACE FUNCTION public.archive_client_cascade(p_client_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE r record; v_rows integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'apenas admin arquiva' USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM public.clients WHERE id = p_client_id AND archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'cliente inexistente ou ja arquivado' USING ERRCODE = 'P0002';
  END IF;

  -- Nunca "pula" a nao-terminal: aborta a transacao inteira.
  IF EXISTS (SELECT 1 FROM public.operations
              WHERE client_id = p_client_id AND archived_at IS NULL
                AND status NOT IN ('concluida', 'cancelada', 'arquivada')) THEN
    RAISE EXCEPTION 'cliente tem operacao nao encerrada' USING ERRCODE = '23514';
  END IF;

  FOR r IN SELECT id FROM public.operations
            WHERE client_id = p_client_id AND archived_at IS NULL LOOP
    PERFORM public.archive_operation_cascade(r.id);
  END LOOP;

  UPDATE public.clients
     SET archived_at = now(),
         journey_status = 'encerrado'
   WHERE id = p_client_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'cascata nao arquivou o cliente' USING ERRCODE = 'P0004';
  END IF;
END $$;