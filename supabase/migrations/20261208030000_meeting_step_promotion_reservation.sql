-- Linear DRY-296: promoção de próximo passo de reunião em tarefa sem duplicata em pedidos simultâneos.
-- Derivada do protótipo provado p1_proto.sql (reserva por geração, id de tarefa pré-alocado, ligação condicionada).
-- Nova migration, forward-only. NÃO aplicar em banco remoto sem revisão humana (só o Rafael aplica).
-- Todas as funções são SECURITY INVOKER: a RLS do usuário que chama vale em cada leitura/escrita. Sem service role.

-- ── Configuração do prazo da reserva (L10): lida da tabela, não fixa no código ──
CREATE TABLE IF NOT EXISTS public.promotion_reservation_config (
  key   text PRIMARY KEY,
  value text NOT NULL
);
INSERT INTO public.promotion_reservation_config (key, value)
VALUES ('reservation_ttl_seconds', '300')
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.promotion_reservation_config ENABLE ROW LEVEL SECURITY;
-- Revoga tudo (inclusive os privilégios padrão da plataforma, que dão ALL a authenticated em tabela nova) ANTES do GRANT mínimo.
REVOKE ALL ON public.promotion_reservation_config FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.promotion_reservation_config TO authenticated;
DROP POLICY IF EXISTS promotion_reservation_config_select ON public.promotion_reservation_config;
CREATE POLICY promotion_reservation_config_select ON public.promotion_reservation_config
  FOR SELECT TO authenticated USING (true);

-- ── Reserva: uma linha por GERAÇÃO de promoção de um passo ──
CREATE TABLE IF NOT EXISTS public.meeting_step_promotion_reservations (
  step_id       uuid NOT NULL REFERENCES public.meeting_agenda_next_steps(id) ON DELETE CASCADE,
  gen           int  NOT NULL DEFAULT 1,
  task_id       uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),   -- id pré-alocado
  frente_id     uuid NOT NULL,                                    -- resolvida uma vez, na reserva
  state         text NOT NULL DEFAULT 'reserved' CHECK (state IN ('reserved','linked','closed')),
  expires_at    timestamptz NOT NULL,
  closed_at     timestamptz,
  closed_reason text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (step_id, gen)
);
-- No máximo UMA geração aberta por passo.
CREATE UNIQUE INDEX IF NOT EXISTS uq_meeting_step_promotion_one_open
  ON public.meeting_step_promotion_reservations(step_id) WHERE state IN ('reserved','linked');

COMMENT ON TABLE public.meeting_step_promotion_reservations IS
  'reunião: reserva por geração da promoção passo -> tarefa (DRY-296). Acesso por RLS espelhando meeting_agenda_next_steps; sem service role.';

ALTER TABLE public.meeting_step_promotion_reservations ENABLE ROW LEVEL SECURITY;
-- Revoga tudo (inclusive os privilégios padrão da plataforma) ANTES do GRANT mínimo: sem TRUNCATE, DELETE, TRIGGER nem REFERENCES.
REVOKE ALL ON public.meeting_step_promotion_reservations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.meeting_step_promotion_reservations TO authenticated;
-- Só as colunas que as funções INVOKER gravam (task_id, state inicial e created_at vêm de DEFAULT; step_id/gen/task_id não mudam em UPDATE).
GRANT INSERT (step_id, gen, frente_id, expires_at) ON public.meeting_step_promotion_reservations TO authenticated;
GRANT UPDATE (state, closed_at, closed_reason) ON public.meeting_step_promotion_reservations TO authenticated;

DROP POLICY IF EXISTS meeting_step_promotion_reservations_select ON public.meeting_step_promotion_reservations;
CREATE POLICY meeting_step_promotion_reservations_select ON public.meeting_step_promotion_reservations
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.meeting_agenda_next_steps s
    JOIN public.meetings m ON m.id = s.meeting_id
    WHERE s.id = meeting_step_promotion_reservations.step_id
      AND public.can_see_operation(m.operation_id)
  ));

DROP POLICY IF EXISTS meeting_step_promotion_reservations_insert ON public.meeting_step_promotion_reservations;
CREATE POLICY meeting_step_promotion_reservations_insert ON public.meeting_step_promotion_reservations
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.meeting_agenda_next_steps s
    JOIN public.meetings m ON m.id = s.meeting_id
    -- Colunas da linha nova QUALIFICADAS: "frente_id" solto resolveria para s.frente_id (coluna do passo), não a da reserva.
    JOIN public.frentes f ON f.id = meeting_step_promotion_reservations.frente_id AND f.operation_id = m.operation_id   -- frente da reserva na MESMA operação do passo
    WHERE s.id = meeting_step_promotion_reservations.step_id
      AND public.can_see_operation(m.operation_id)
  ));

DROP POLICY IF EXISTS meeting_step_promotion_reservations_update ON public.meeting_step_promotion_reservations;
CREATE POLICY meeting_step_promotion_reservations_update ON public.meeting_step_promotion_reservations
  FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.meeting_agenda_next_steps s
    JOIN public.meetings m ON m.id = s.meeting_id
    WHERE s.id = meeting_step_promotion_reservations.step_id
      AND public.can_see_operation(m.operation_id)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.meeting_agenda_next_steps s
    JOIN public.meetings m ON m.id = s.meeting_id
    -- Colunas da linha nova QUALIFICADAS: "frente_id" solto resolveria para s.frente_id (coluna do passo), não a da reserva.
    JOIN public.frentes f ON f.id = meeting_step_promotion_reservations.frente_id AND f.operation_id = m.operation_id   -- frente da reserva na MESMA operação do passo
    WHERE s.id = meeting_step_promotion_reservations.step_id
      AND public.can_see_operation(m.operation_id)
  ));

-- ── Prazo da reserva: lido da configuração (300 s por padrão; 300 também se a linha faltar) ──
CREATE OR REPLACE FUNCTION public.promotion_reservation_ttl()
RETURNS interval
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT make_interval(secs => coalesce(
    (SELECT value::numeric FROM public.promotion_reservation_config WHERE key = 'reservation_ttl_seconds'),
    300))
$$;

-- ── Frente: mesma validação do TS (meeting-next-step-tasks.ts, resolveFrenteIdForNextStep) ──
CREATE OR REPLACE FUNCTION public.resolve_frente_for_next_step(p_operation uuid, p_explicit uuid, OUT frente_id uuid, OUT reason text)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE f record; n int; one uuid;
BEGIN
  IF p_explicit IS NOT NULL THEN
    SELECT id, operation_id, archived_at INTO f FROM public.frentes WHERE id = p_explicit;
    IF NOT FOUND OR f.archived_at IS NOT NULL OR f.operation_id IS DISTINCT FROM p_operation THEN
      reason := 'no_frente'; RETURN;
    END IF;
    frente_id := f.id; RETURN;
  END IF;
  SELECT count(*), (array_agg(id))[1] INTO n, one FROM public.frentes WHERE operation_id = p_operation AND archived_at IS NULL;
  IF n = 0 THEN reason := 'no_frente'; RETURN; END IF;
  IF n > 1 THEN reason := 'ambiguous_frente'; RETURN; END IF;
  frente_id := one;
END $$;

-- ── Reserva de promoção por passo/geração ──
-- p_caller: 'participante' | 'legado'. p_explicit_frente: frente pedida pelo chamador (nula = a do passo / única da operação).
-- Resultados: ok:true (task_id, state, gen, reserved_now) | ok:false reason ∈ already_linked, ponte_divergente, empty,
--             no_frente, ambiguous_frente, rx_tarefa_inexistente.
CREATE OR REPLACE FUNCTION public.reserve_step_promotion(p_step uuid, p_caller text DEFAULT 'legado', p_explicit_frente uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE s record; m record; cur record; fr record; v_reason text; v_gen int; n_ins int; task_exists boolean; guard int := 0;
BEGIN
  IF p_caller NOT IN ('legado', 'participante') THEN RAISE EXCEPTION 'invalid_caller'; END IF;
  LOOP
    guard := guard + 1; IF guard > 20 THEN RAISE EXCEPTION 'reserve_step_promotion: sem convergência'; END IF;
    -- Serializa a substituição da reserva com quem materializa uma tarefa. Sob RLS, passo invisível = step_not_found.
    PERFORM 1 FROM public.meeting_agenda_next_steps WHERE id = p_step FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'step_not_found'; END IF;
    SELECT * INTO s FROM public.meeting_agenda_next_steps WHERE id = p_step;
    IF NOT FOUND THEN RAISE EXCEPTION 'step_not_found'; END IF;
    SELECT * INTO m FROM public.meetings WHERE id = s.meeting_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'step_not_found'; END IF;
    SELECT * INTO cur FROM public.meeting_step_promotion_reservations WHERE step_id = p_step AND state IN ('reserved','linked');
    v_reason := NULL;
    IF FOUND THEN
      task_exists := EXISTS (SELECT 1 FROM public.tasks WHERE id = cur.task_id);
      IF s.task_id IS NOT NULL THEN
        IF s.task_id <> cur.task_id THEN
          RETURN jsonb_build_object('ok', false, 'reason', 'ponte_divergente', 'task_id', cur.task_id, 'step_task_id', s.task_id);
        END IF;
        IF cur.state = 'reserved' THEN
          UPDATE public.meeting_step_promotion_reservations SET state = 'linked' WHERE step_id = p_step AND gen = cur.gen;
        END IF;
        RETURN jsonb_build_object('ok', true, 'task_id', cur.task_id, 'state', 'linked', 'gen', cur.gen, 'reserved_now', false);
      END IF;
      -- passo sem task_id e com geração aberta
      IF cur.state = 'linked' THEN
        IF task_exists THEN v_reason := 'task_id_anulado';                        -- T19: ligado e depois anulado -> repromove (como hoje)
        ELSIF p_caller = 'participante' THEN
          RETURN jsonb_build_object('ok', false, 'reason', 'rx_tarefa_inexistente', 'task_id', cur.task_id);
        ELSE v_reason := 'tarefa_inexistente';                                    -- legado: como hoje, cria outra
        END IF;
      ELSIF task_exists THEN                                                      -- ponte pendente (T10): religar
        RETURN jsonb_build_object('ok', true, 'task_id', cur.task_id, 'state', 'reserved', 'gen', cur.gen, 'reserved_now', false);
      ELSIF now() <= cur.expires_at THEN                                          -- em andamento, dentro do prazo
        IF p_caller = 'legado' THEN RETURN jsonb_build_object('ok', false, 'reason', 'already_linked', 'em_andamento', true); END IF;
        RETURN jsonb_build_object('ok', true, 'task_id', cur.task_id, 'state', 'reserved', 'gen', cur.gen, 'reserved_now', false);
      ELSE v_reason := 'sem_desfecho';                                            -- reserva expirada sem tarefa (V6)
      END IF;
      v_gen := cur.gen + 1;
    ELSE
      IF s.task_id IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'already_linked'); END IF;   -- ligado sem correlação (histórico)
      SELECT coalesce(max(gen), 0) + 1 INTO v_gen FROM public.meeting_step_promotion_reservations WHERE step_id = p_step;
    END IF;
    -- validações ANTES de encerrar qualquer geração
    IF btrim(s.description) IN ('', '—') THEN RETURN jsonb_build_object('ok', false, 'reason', 'empty'); END IF;
    SELECT * INTO fr FROM public.resolve_frente_for_next_step(m.operation_id, coalesce(p_explicit_frente, s.frente_id));
    IF fr.frente_id IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', fr.reason); END IF;
    -- encerrar a geração atual e abrir a nova = um passo só (mesma transação; encerramento condicional)
    IF v_reason IS NOT NULL THEN
      UPDATE public.meeting_step_promotion_reservations SET state = 'closed', closed_at = now(), closed_reason = v_reason
        WHERE step_id = p_step AND gen = cur.gen AND state IN ('reserved','linked');
      GET DIAGNOSTICS n_ins = ROW_COUNT;
      IF n_ins = 0 THEN CONTINUE; END IF;
    END IF;
    INSERT INTO public.meeting_step_promotion_reservations(step_id, gen, frente_id, expires_at)
      VALUES (p_step, v_gen, fr.frente_id, now() + public.promotion_reservation_ttl())
      ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS n_ins = ROW_COUNT;
    IF n_ins = 1 THEN
      SELECT * INTO cur FROM public.meeting_step_promotion_reservations WHERE step_id = p_step AND gen = v_gen;
      RETURN jsonb_build_object('ok', true, 'task_id', cur.task_id, 'state', 'reserved', 'gen', v_gen, 'reserved_now', true);
    END IF;
    -- perdeu a abertura: relê e converge para a geração do vencedor
  END LOOP;
END $$;

-- ── Efeito: cria a tarefa com o id reservado (idempotente). O responsável só é inserido quando ESTA chamada criou a tarefa (rc = 1). ──
-- Título/descrição/responsável vêm calculados do TS (buildTaskTitleAndBody / appendExternalAssigneeNote); o SQL não recalcula texto.
-- p_assignee: pessoa interna (nula quando sem responsável ou externo; a nota do externo já vem em p_description).
-- p_fallback_*: título/descrição com a nota de responsável, aplicados se o INSERT do responsável falhar (preserva o comportamento de hoje).
-- Retorna {created: bool, assignee_skipped: bool}.
CREATE OR REPLACE FUNCTION public.create_reserved_task(
  p_step uuid,
  p_title text,
  p_description text,
  p_assignee uuid DEFAULT NULL,
  p_fallback_title text DEFAULT NULL,
  p_fallback_description text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE s record; m record; r record; rc int; v_skipped boolean := false;
BEGIN
  -- Mesmo lock da reserva: um criador antigo não pode inserir depois da rotação.
  PERFORM 1 FROM public.meeting_agenda_next_steps WHERE id = p_step FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'step_not_found'; END IF;
  SELECT * INTO r FROM public.meeting_step_promotion_reservations WHERE step_id = p_step AND state IN ('reserved','linked') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'no_reservation'; END IF;
  SELECT * INTO s FROM public.meeting_agenda_next_steps WHERE id = p_step;
  SELECT * INTO m FROM public.meetings WHERE id = s.meeting_id;
  INSERT INTO public.tasks(id, frente_id, operation_id, title, description, status, parent_task_id, due_date, source_meeting_id)
    VALUES (r.task_id, r.frente_id, m.operation_id, p_title, p_description, 'todo', NULL, s.due_date, m.id)
    ON CONFLICT (id) DO NOTHING;
  GET DIAGNOSTICS rc = ROW_COUNT;
  IF rc = 1 AND p_assignee IS NOT NULL THEN
    BEGIN
      INSERT INTO public.task_assignees(task_id, person_id) VALUES (r.task_id, p_assignee)
        ON CONFLICT DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      -- Fallback de hoje (meeting-next-step-tasks.ts:163-181): falha do responsável vira nota na tarefa.
      -- O subbloco desfaz só o INSERT do responsável; a tarefa continua na transação.
      IF p_fallback_title IS NOT NULL THEN
        UPDATE public.tasks SET title = p_fallback_title, description = p_fallback_description WHERE id = r.task_id;
        v_skipped := true;
      END IF;
    END;
  END IF;
  RETURN jsonb_build_object('created', rc = 1, 'assignee_skipped', v_skipped);
END $$;

-- ── Ligação do passo à tarefa reservada: condicionada a task_id nulo ou ao mesmo valor ──
CREATE OR REPLACE FUNCTION public.link_reserved_task(p_step uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE r record; rc int; cur_task uuid; s record; m record; t record;
BEGIN
  SELECT * INTO r FROM public.meeting_step_promotion_reservations WHERE step_id = p_step AND state IN ('reserved','linked');
  IF NOT FOUND THEN RAISE EXCEPTION 'no_reservation'; END IF;
  SELECT * INTO s FROM public.meeting_agenda_next_steps WHERE id = p_step;
  IF NOT FOUND THEN RAISE EXCEPTION 'step_not_found'; END IF;
  SELECT * INTO m FROM public.meetings WHERE id = s.meeting_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'step_not_found'; END IF;
  SELECT id, operation_id, source_meeting_id INTO t FROM public.tasks WHERE id = r.task_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'reserved_task_missing'; END IF;
  -- Tarefa de outra reunião/operação (reserva forjada por escrita direta): recusa e NÃO liga.
  IF t.source_meeting_id IS DISTINCT FROM s.meeting_id OR t.operation_id IS DISTINCT FROM m.operation_id THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'rx_tarefa_alheia', 'task_id', r.task_id);
  END IF;
  UPDATE public.meeting_agenda_next_steps SET task_id = r.task_id WHERE id = p_step AND (task_id IS NULL OR task_id = r.task_id);
  GET DIAGNOSTICS rc = ROW_COUNT;
  IF rc = 0 THEN
    SELECT task_id INTO cur_task FROM public.meeting_agenda_next_steps WHERE id = p_step;
    IF NOT FOUND THEN RAISE EXCEPTION 'step_not_found'; END IF;
    RETURN jsonb_build_object('ok', false, 'reason', 'ponte_divergente', 'task_id', r.task_id, 'step_task_id', cur_task);   -- NÃO marca linked, NÃO sobrescreve
  END IF;
  UPDATE public.meeting_step_promotion_reservations SET state = 'linked' WHERE step_id = p_step AND gen = r.gen;
  RETURN jsonb_build_object('ok', true, 'task_id', r.task_id);
END $$;

-- ── Promoção completa: reserva -> tarefa (+ responsável quando rc=1) -> ligação, numa única transação (um RPC) ──
CREATE OR REPLACE FUNCTION public.promote_step(
  p_step uuid,
  p_caller text DEFAULT 'legado',
  p_explicit_frente uuid DEFAULT NULL,
  p_title text DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_assignee uuid DEFAULT NULL,
  p_fallback_title text DEFAULT NULL,
  p_fallback_description text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE r jsonb; l jsonb; c jsonb; v_frente uuid;
BEGIN
  IF p_title IS NULL OR btrim(p_title) = '' THEN RAISE EXCEPTION 'title_required'; END IF;
  r := public.reserve_step_promotion(p_step, p_caller, p_explicit_frente);
  IF NOT (r->>'ok')::boolean THEN RETURN r; END IF;
  c := public.create_reserved_task(p_step, p_title, p_description, p_assignee, p_fallback_title, p_fallback_description);
  l := public.link_reserved_task(p_step);
  IF NOT (l->>'ok')::boolean THEN RETURN l; END IF;
  IF p_caller = 'legado' AND NOT (r->>'reserved_now')::boolean THEN    -- perdedor ou religação, no legado, vira already_linked
    RETURN jsonb_build_object('ok', false, 'reason', 'already_linked', 'task_id', r->>'task_id');
  END IF;
  SELECT frente_id INTO v_frente FROM public.tasks WHERE id = (r->>'task_id')::uuid;
  RETURN jsonb_build_object('ok', true, 'step_id', p_step, 'task_id', r->>'task_id', 'frente_id', v_frente, 'gen', r->'gen',
    'task_created_by_this_call', (c->>'created')::boolean, 'assignee_skipped', (c->>'assignee_skipped')::boolean);
END $$;

REVOKE ALL ON FUNCTION public.promotion_reservation_ttl() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.resolve_frente_for_next_step(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reserve_step_promotion(uuid, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_reserved_task(uuid, text, text, uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.link_reserved_task(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.promote_step(uuid, text, uuid, text, text, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promotion_reservation_ttl() TO authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_frente_for_next_step(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_step_promotion(uuid, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_reserved_task(uuid, text, text, uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.link_reserved_task(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.promote_step(uuid, text, uuid, text, text, uuid, text, text) TO authenticated;

COMMENT ON FUNCTION public.promote_step(uuid, text, uuid, text, text, uuid, text, text) IS
  'DRY-296: promoção passo -> tarefa em uma transação; reserva por geração, responsável só quando esta chamada criou a tarefa. SECURITY INVOKER/RLS.';
NOTIFY pgrst, 'reload schema';
