-- integration: webhooks de saída para eventos de tarefa (fila outbox + entrega assíncrona).

CREATE TABLE IF NOT EXISTS public.task_webhook_destinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  target_url text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  event_task_created boolean NOT NULL DEFAULT true,
  event_task_status_changed boolean NOT NULL DEFAULT true,
  event_task_completed boolean NOT NULL DEFAULT true,
  event_task_comment_added boolean NOT NULL DEFAULT false,
  signing_secret_prefix text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_task_webhook_destinations_name_len
    CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  CONSTRAINT chk_task_webhook_destinations_url_len
    CHECK (char_length(btrim(target_url)) BETWEEN 12 AND 2048),
  CONSTRAINT chk_task_webhook_destinations_url_https
    CHECK (btrim(target_url) ~ '^https://')
);

COMMENT ON TABLE public.task_webhook_destinations IS
  'integration: destinos de webhook para eventos de tarefa. Segredo em tabela separada; config admin-only.';

CREATE TABLE IF NOT EXISTS public.task_webhook_destination_secrets (
  destination_id uuid PRIMARY KEY,
  signing_secret text NOT NULL,
  secret_prefix text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_task_webhook_destination_secrets_destination
    FOREIGN KEY (destination_id)
    REFERENCES public.task_webhook_destinations (id) ON DELETE CASCADE,
  CONSTRAINT chk_task_webhook_destination_secrets_len
    CHECK (char_length(signing_secret) >= 16 AND char_length(signing_secret) <= 256)
);

COMMENT ON TABLE public.task_webhook_destination_secrets IS
  'integration: segredo HMAC por destino. Sem policies authenticated — leitura só service_role no dispatch.';

CREATE TYPE public.task_webhook_outbox_status AS ENUM (
  'pending',
  'delivered',
  'failed',
  'dead'
);

CREATE TABLE IF NOT EXISTS public.task_webhook_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id uuid NOT NULL,
  event_type text NOT NULL,
  task_id uuid,
  comment_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  task_previous_status text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status public.task_webhook_outbox_status NOT NULL DEFAULT 'pending',
  attempt_count integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_http_status integer,
  last_response_excerpt text,
  last_error text,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  idempotency_key text NOT NULL,
  CONSTRAINT fk_task_webhook_outbox_destination
    FOREIGN KEY (destination_id)
    REFERENCES public.task_webhook_destinations (id) ON DELETE CASCADE,
  CONSTRAINT fk_task_webhook_outbox_task
    FOREIGN KEY (task_id)
    REFERENCES public.tasks (id) ON DELETE SET NULL,
  CONSTRAINT fk_task_webhook_outbox_comment
    FOREIGN KEY (comment_id)
    REFERENCES public.task_comments (id) ON DELETE SET NULL,
  CONSTRAINT chk_task_webhook_outbox_event_type
    CHECK (
      event_type IN (
        'task.created',
        'task.status_changed',
        'task.completed',
        'task.comment_added',
        'task.webhook_test'
      )
    ),
  CONSTRAINT chk_task_webhook_outbox_attempt_count
    CHECK (attempt_count >= 0 AND attempt_count <= 20),
  CONSTRAINT uq_task_webhook_outbox_idempotency UNIQUE (idempotency_key)
);

COMMENT ON TABLE public.task_webhook_outbox IS
  'integration: fila outbox de webhooks de tarefa. Escrita via trigger; dispatch service_role. Admin lê entregas.';

CREATE INDEX IF NOT EXISTS idx_task_webhook_outbox_dispatch
  ON public.task_webhook_outbox (status, next_attempt_at)
  WHERE status IN ('pending', 'failed');

CREATE INDEX IF NOT EXISTS idx_task_webhook_outbox_destination_created
  ON public.task_webhook_outbox (destination_id, created_at DESC);

DROP TRIGGER IF EXISTS set_task_webhook_destinations_updated_at ON public.task_webhook_destinations;
CREATE TRIGGER set_task_webhook_destinations_updated_at
  BEFORE UPDATE ON public.task_webhook_destinations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_task_webhook_outbox_updated_at ON public.task_webhook_outbox;
CREATE TRIGGER set_task_webhook_outbox_updated_at
  BEFORE UPDATE ON public.task_webhook_outbox
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── Actor (perfil ou token MCP) ─────────────────────────────────────────────

CREATE UNLOGGED TABLE IF NOT EXISTS public.task_webhook_actor_hints (
  profile_id uuid PRIMARY KEY,
  mcp_token_id uuid NOT NULL,
  set_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_task_webhook_actor_hints_profile
    FOREIGN KEY (profile_id) REFERENCES public.profiles (id) ON DELETE CASCADE,
  CONSTRAINT fk_task_webhook_actor_hints_token
    FOREIGN KEY (mcp_token_id) REFERENCES public.profile_agent_tokens (id) ON DELETE CASCADE
);

COMMENT ON TABLE public.task_webhook_actor_hints IS
  'integration: hint efêmero profile→token MCP para actor em webhook (MCP usa várias round-trips HTTP).';

CREATE OR REPLACE FUNCTION public.set_task_webhook_actor_context(p_mcp_token_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF p_mcp_token_id IS NOT NULL THEN
    PERFORM set_config('deliveryos.mcp_token_id', p_mcp_token_id::text, true);
    IF auth.uid() IS NOT NULL THEN
      INSERT INTO public.task_webhook_actor_hints (profile_id, mcp_token_id, set_at)
      VALUES (auth.uid(), p_mcp_token_id, now())
      ON CONFLICT (profile_id) DO UPDATE
      SET mcp_token_id = EXCLUDED.mcp_token_id,
          set_at = now();
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.set_task_webhook_actor_context(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_task_webhook_actor_context(uuid) TO authenticated, service_role;

COMMENT ON FUNCTION public.set_task_webhook_actor_context(uuid) IS
  'integration: SET LOCAL deliveryos.mcp_token_id para actor em triggers de webhook (MCP).';

CREATE OR REPLACE FUNCTION public.task_webhook_actor_snapshot()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_mcp_raw text := nullif(current_setting('deliveryos.mcp_token_id', true), '');
  v_mcp_id uuid;
  v_display text;
  v_token_name text;
BEGIN
  IF v_mcp_raw IS NOT NULL THEN
    BEGIN
      v_mcp_id := v_mcp_raw::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      v_mcp_id := NULL;
    END;
  END IF;

  IF v_mcp_id IS NULL AND v_uid IS NOT NULL THEN
    SELECT h.mcp_token_id INTO v_mcp_id
    FROM public.task_webhook_actor_hints h
    WHERE h.profile_id = v_uid
      AND h.set_at >= now() - interval '5 minutes';
  END IF;

  IF v_mcp_id IS NOT NULL THEN
    SELECT t.name INTO v_token_name
    FROM public.profile_agent_tokens t
    WHERE t.id = v_mcp_id;
    RETURN jsonb_build_object(
      'kind', 'mcp_token',
      'mcp_token_id', v_mcp_id,
      'mcp_token_name', v_token_name,
      'profile_id', v_uid
    );
  END IF;

  IF v_uid IS NOT NULL THEN
    SELECT p.display_name INTO v_display FROM public.profiles p WHERE p.id = v_uid;
    RETURN jsonb_build_object(
      'kind', 'profile',
      'profile_id', v_uid,
      'display_name', coalesce(nullif(btrim(v_display), ''), 'Membro')
    );
  END IF;

  RETURN jsonb_build_object('kind', 'system');
END;
$$;

REVOKE ALL ON FUNCTION public.task_webhook_actor_snapshot() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.task_webhook_actor_snapshot() TO authenticated, service_role;

-- ── Enfileiramento ─────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.task_webhook_enqueue_for_task(
  p_task_id uuid,
  p_event_type text,
  p_previous_status text DEFAULT NULL,
  p_payload_extra jsonb DEFAULT '{}'::jsonb,
  p_comment_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  d RECORD;
  v_actor jsonb;
  v_key text;
BEGIN
  v_actor := public.task_webhook_actor_snapshot();

  FOR d IN
    SELECT id, event_task_created, event_task_status_changed,
           event_task_completed, event_task_comment_added
    FROM public.task_webhook_destinations
    WHERE enabled = true
  LOOP
    IF p_event_type = 'task.created' AND NOT d.event_task_created THEN
      CONTINUE;
    ELSIF p_event_type = 'task.status_changed' AND NOT d.event_task_status_changed THEN
      CONTINUE;
    ELSIF p_event_type = 'task.completed' AND NOT d.event_task_completed THEN
      CONTINUE;
    ELSIF p_event_type = 'task.comment_added' AND NOT d.event_task_comment_added THEN
      CONTINUE;
    ELSIF p_event_type = 'task.webhook_test' THEN
      NULL;
    ELSIF p_event_type NOT IN (
      'task.created', 'task.status_changed', 'task.completed',
      'task.comment_added', 'task.webhook_test'
    ) THEN
      CONTINUE;
    END IF;

    v_key :=
      d.id::text || '|' || p_event_type || '|' || coalesce(p_task_id::text, 'none') || '|' ||
      txid_current()::text || '|' || random()::text;

    INSERT INTO public.task_webhook_outbox (
      destination_id,
      event_type,
      task_id,
      comment_id,
      occurred_at,
      actor_snapshot,
      task_previous_status,
      payload,
      idempotency_key
    )
    VALUES (
      d.id,
      p_event_type,
      p_task_id,
      p_comment_id,
      now(),
      v_actor,
      p_previous_status,
      coalesce(p_payload_extra, '{}'::jsonb),
      v_key
    )
    ON CONFLICT (idempotency_key) DO NOTHING;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.task_webhook_enqueue_for_task(uuid, text, text, jsonb, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.task_webhook_enqueue_for_task(uuid, text, text, jsonb, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.trg_task_webhook_outbox_tasks()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.task_webhook_enqueue_for_task(NEW.id, 'task.created', NULL, '{}'::jsonb);
    IF public.task_status_is_done(NEW.status) THEN
      PERFORM public.task_webhook_enqueue_for_task(NEW.id, 'task.completed', NULL, '{}'::jsonb);
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      PERFORM public.task_webhook_enqueue_for_task(
        NEW.id,
        'task.status_changed',
        OLD.status,
        jsonb_build_object('new_status', NEW.status)
      );
      IF public.task_status_is_done(NEW.status)
         AND NOT public.task_status_is_done(OLD.status) THEN
        PERFORM public.task_webhook_enqueue_for_task(NEW.id, 'task.completed', OLD.status, '{}'::jsonb);
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_task_webhook_outbox_tasks ON public.tasks;
CREATE TRIGGER trg_task_webhook_outbox_tasks
  AFTER INSERT OR UPDATE OF status ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.trg_task_webhook_outbox_tasks();

CREATE OR REPLACE FUNCTION public.trg_task_webhook_outbox_comments()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.task_webhook_enqueue_for_task(
      NEW.task_id,
      'task.comment_added',
      NULL,
      jsonb_build_object('comment_id', NEW.id),
      NEW.id
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_task_webhook_outbox_comments ON public.task_comments;
CREATE TRIGGER trg_task_webhook_outbox_comments
  AFTER INSERT ON public.task_comments
  FOR EACH ROW EXECUTE FUNCTION public.trg_task_webhook_outbox_comments();

-- ── Admin CRUD destinos (segredo write-only) ─────────────────────────────────

CREATE OR REPLACE FUNCTION public.create_task_webhook_destination(
  p_name text,
  p_target_url text,
  p_signing_secret text,
  p_enabled boolean DEFAULT true,
  p_event_task_created boolean DEFAULT true,
  p_event_task_status_changed boolean DEFAULT true,
  p_event_task_completed boolean DEFAULT true,
  p_event_task_comment_added boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_secret text;
  v_prefix text;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'code', 'forbidden');
  END IF;

  v_secret := btrim(coalesce(p_signing_secret, ''));
  IF char_length(v_secret) < 16 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'secret_too_short');
  END IF;

  INSERT INTO public.task_webhook_destinations (
    name, target_url, enabled,
    event_task_created, event_task_status_changed,
    event_task_completed, event_task_comment_added
  )
  VALUES (
  btrim(p_name),
  btrim(p_target_url),
  coalesce(p_enabled, true),
  coalesce(p_event_task_created, true),
  coalesce(p_event_task_status_changed, true),
  coalesce(p_event_task_completed, true),
  coalesce(p_event_task_comment_added, false)
  )
  RETURNING id INTO v_id;

  v_prefix := left(v_secret, 8);
  UPDATE public.task_webhook_destinations SET signing_secret_prefix = v_prefix WHERE id = v_id;
  INSERT INTO public.task_webhook_destination_secrets (destination_id, signing_secret, secret_prefix)
  VALUES (v_id, v_secret, v_prefix);

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_id,
    'secret_prefix', v_prefix
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_task_webhook_destination(text, text, text, boolean, boolean, boolean, boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_task_webhook_destination(text, text, text, boolean, boolean, boolean, boolean, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_task_webhook_destination(
  p_id uuid,
  p_name text DEFAULT NULL,
  p_target_url text DEFAULT NULL,
  p_enabled boolean DEFAULT NULL,
  p_event_task_created boolean DEFAULT NULL,
  p_event_task_status_changed boolean DEFAULT NULL,
  p_event_task_completed boolean DEFAULT NULL,
  p_event_task_comment_added boolean DEFAULT NULL,
  p_signing_secret text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_secret text;
  v_prefix text;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'code', 'forbidden');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.task_webhook_destinations WHERE id = p_id) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found');
  END IF;

  UPDATE public.task_webhook_destinations d
  SET
    name = coalesce(nullif(btrim(p_name), ''), d.name),
    target_url = coalesce(nullif(btrim(p_target_url), ''), d.target_url),
    enabled = coalesce(p_enabled, d.enabled),
    event_task_created = coalesce(p_event_task_created, d.event_task_created),
    event_task_status_changed = coalesce(p_event_task_status_changed, d.event_task_status_changed),
    event_task_completed = coalesce(p_event_task_completed, d.event_task_completed),
    event_task_comment_added = coalesce(p_event_task_comment_added, d.event_task_comment_added),
    updated_at = now()
  WHERE d.id = p_id;

  v_secret := nullif(btrim(coalesce(p_signing_secret, '')), '');
  IF v_secret IS NOT NULL THEN
    IF char_length(v_secret) < 16 THEN
      RETURN jsonb_build_object('ok', false, 'code', 'secret_too_short');
    END IF;
    v_prefix := left(v_secret, 8);
    INSERT INTO public.task_webhook_destination_secrets (destination_id, signing_secret, secret_prefix, updated_at)
    VALUES (p_id, v_secret, v_prefix, now())
    ON CONFLICT (destination_id) DO UPDATE
    SET signing_secret = EXCLUDED.signing_secret,
        secret_prefix = EXCLUDED.secret_prefix,
        updated_at = now();
    UPDATE public.task_webhook_destinations SET signing_secret_prefix = v_prefix WHERE id = p_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'id', p_id);
END;
$$;

REVOKE ALL ON FUNCTION public.update_task_webhook_destination(uuid, text, text, boolean, boolean, boolean, boolean, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_task_webhook_destination(uuid, text, text, boolean, boolean, boolean, boolean, boolean, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.enqueue_task_webhook_test(p_destination_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key text;
  v_outbox_id uuid;
  v_actor jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('ok', false, 'code', 'forbidden');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.task_webhook_destinations d WHERE d.id = p_destination_id
  ) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found');
  END IF;

  v_actor := public.task_webhook_actor_snapshot();
  v_key :=
    p_destination_id::text || '|task.webhook_test|' || txid_current()::text || '|' || random()::text;

  INSERT INTO public.task_webhook_outbox (
    destination_id, event_type, task_id, occurred_at, actor_snapshot, payload, idempotency_key
  )
  VALUES (
    p_destination_id,
    'task.webhook_test',
    NULL,
    now(),
    v_actor,
    jsonb_build_object('message', 'DeliveryOS webhook test'),
    v_key
  )
  RETURNING id INTO v_outbox_id;

  RETURN jsonb_build_object('ok', true, 'outbox_id', v_outbox_id);
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_task_webhook_test(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enqueue_task_webhook_test(uuid) TO authenticated;

-- Dispatch: claim + mark (service_role)
CREATE OR REPLACE FUNCTION public.claim_task_webhook_outbox_batch(p_limit integer DEFAULT 20)
RETURNS TABLE (
  outbox_id uuid,
  destination_id uuid,
  target_url text,
  signing_secret text,
  event_type text,
  task_id uuid,
  comment_id uuid,
  occurred_at timestamptz,
  actor_snapshot jsonb,
  task_previous_status text,
  payload jsonb,
  attempt_count integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH picked AS (
    SELECT o.id
    FROM public.task_webhook_outbox o
    WHERE o.status IN ('pending', 'failed')
      AND o.next_attempt_at <= now()
      AND o.attempt_count < 5
    ORDER BY o.next_attempt_at ASC, o.created_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT greatest(1, least(coalesce(p_limit, 20), 50))
  ),
  bumped AS (
    UPDATE public.task_webhook_outbox o
    SET attempt_count = o.attempt_count + 1,
        updated_at = now()
    FROM picked p
    WHERE o.id = p.id
    RETURNING o.*
  )
  SELECT
    b.id,
    b.destination_id,
    d.target_url,
    s.signing_secret,
    b.event_type,
    b.task_id,
    b.comment_id,
    b.occurred_at,
    b.actor_snapshot,
    b.task_previous_status,
    b.payload,
    b.attempt_count
  FROM bumped b
  JOIN public.task_webhook_destinations d ON d.id = b.destination_id
  JOIN public.task_webhook_destination_secrets s ON s.destination_id = b.destination_id
  WHERE d.enabled = true;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_task_webhook_outbox_batch(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_task_webhook_outbox_batch(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.finish_task_webhook_outbox_delivery(
  p_outbox_id uuid,
  p_ok boolean,
  p_http_status integer DEFAULT NULL,
  p_response_excerpt text DEFAULT NULL,
  p_error text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempts integer;
  v_backoff interval;
BEGIN
  SELECT attempt_count INTO v_attempts
  FROM public.task_webhook_outbox WHERE id = p_outbox_id FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF p_ok THEN
    UPDATE public.task_webhook_outbox
    SET status = 'delivered',
        delivered_at = now(),
        last_http_status = p_http_status,
        last_response_excerpt = left(coalesce(p_response_excerpt, ''), 500),
        last_error = NULL,
        updated_at = now()
    WHERE id = p_outbox_id;
    RETURN;
  END IF;

  IF v_attempts >= 5 THEN
    UPDATE public.task_webhook_outbox
    SET status = 'dead',
        last_http_status = p_http_status,
        last_response_excerpt = left(coalesce(p_response_excerpt, ''), 500),
        last_error = left(coalesce(p_error, 'delivery_failed'), 500),
        updated_at = now()
    WHERE id = p_outbox_id;
    RETURN;
  END IF;

  v_backoff := (power(2, greatest(v_attempts, 1)) * interval '1 minute');
  UPDATE public.task_webhook_outbox
  SET status = 'failed',
      next_attempt_at = now() + v_backoff,
      last_http_status = p_http_status,
      last_response_excerpt = left(coalesce(p_response_excerpt, ''), 500),
      last_error = left(coalesce(p_error, 'delivery_failed'), 500),
      updated_at = now()
  WHERE id = p_outbox_id;
END;
$$;

REVOKE ALL ON FUNCTION public.finish_task_webhook_outbox_delivery(uuid, boolean, integer, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.finish_task_webhook_outbox_delivery(uuid, boolean, integer, text, text) TO service_role;

-- ── RLS ────────────────────────────────────────────────────────────────────

ALTER TABLE public.task_webhook_destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_webhook_destination_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_webhook_outbox ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS task_webhook_destinations_admin_all ON public.task_webhook_destinations;
CREATE POLICY task_webhook_destinations_admin_all ON public.task_webhook_destinations
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- secrets: nenhum acesso authenticated (dispatch via SECURITY DEFINER + service_role)

DROP POLICY IF EXISTS task_webhook_outbox_admin_select ON public.task_webhook_outbox;
CREATE POLICY task_webhook_outbox_admin_select ON public.task_webhook_outbox
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS task_webhook_outbox_service ON public.task_webhook_outbox;
CREATE POLICY task_webhook_outbox_service ON public.task_webhook_outbox
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS task_webhook_destination_secrets_service ON public.task_webhook_destination_secrets;
CREATE POLICY task_webhook_destination_secrets_service ON public.task_webhook_destination_secrets
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON TABLE public.task_webhook_destination_secrets FROM authenticated, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.task_webhook_destination_secrets TO service_role;

NOTIFY pgrst, 'reload schema';