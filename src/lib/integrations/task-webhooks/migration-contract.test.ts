import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(
    process.cwd(),
    "supabase/migrations/20261230150000_task_webhook_outbound.sql",
  ),
  "utf8",
);

describe("migration 20261230150000 task webhook outbound", () => {
  it("destinos e outbox com RLS admin; segredos sem grant authenticated", () => {
    expect(sql).toContain("task_webhook_destinations_admin_all");
    expect(sql).toContain("task_webhook_outbox_admin_select");
    expect(sql).toContain(
      "REVOKE ALL ON TABLE public.task_webhook_destination_secrets FROM PUBLIC, anon, authenticated",
    );
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.claim_task_webhook_outbox_batch\(integer\) FROM anon, authenticated/,
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.claim_task_webhook_outbox_batch\(integer\) TO service_role/,
    );
  });

  it("triggers em tasks e task_comments", () => {
    expect(sql).toContain("trg_task_webhook_outbox_tasks");
    expect(sql).toContain("trg_task_webhook_outbox_comments");
    expect(sql).toContain("task_status_is_done");
  });

  it("backoff em finish_task_webhook_outbox_delivery", () => {
    expect(sql).toContain("interval '90 seconds'");
    expect(sql).toContain("power(2, greatest(v_attempts - 1, 0))");
    expect(sql).toMatch(/v_attempts >= 5[\s\S]*status = 'dead'/);
  });

  it("claim só pega destino habilitado com segredo e usa lease processing", () => {
    expect(sql).toContain("d.enabled = true");
    expect(sql).toContain("task_webhook_destination_secrets");
    expect(sql).toContain("status = 'processing'");
    expect(sql).toContain("locked_until = now() + interval '15 minutes'");
    expect(sql).toContain("AND status = 'processing'");
    expect(sql).toContain("AND locked_until >= now()");
    expect(sql).not.toContain("task_webhook_actor_hints");
  });

  it("triggers não abortam transação da tarefa", () => {
    expect(sql).toContain("EXCEPTION WHEN OTHERS THEN");
    expect(sql).toContain("RAISE WARNING 'task_webhook_enqueue");
  });

  it("hotfix 170000 usa profiles.name no actor snapshot", () => {
    const hotfix = readFileSync(
      join(
        process.cwd(),
        "supabase/migrations/20261230170000_fix_task_webhook_actor_name.sql",
      ),
      "utf8",
    );
    expect(hotfix).toContain("SELECT p.name INTO v_display");
    expect(hotfix).toContain("task_webhook_enqueue_errors");
    expect(hotfix).toContain("task_webhook_log_enqueue_error");
  });

  it("REVOKE explícito de anon/authenticated em funções sensíveis", () => {
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.task_webhook_actor_snapshot\(\) FROM anon, authenticated/,
    );
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.claim_task_webhook_outbox_batch\(integer\) FROM anon, authenticated/,
    );
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.finish_task_webhook_outbox_delivery\([^)]+\) FROM anon, authenticated/,
    );
  });
});