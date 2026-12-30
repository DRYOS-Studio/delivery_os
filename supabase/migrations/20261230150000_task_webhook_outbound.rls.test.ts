import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(process.cwd(), "supabase/migrations/20261230150000_task_webhook_outbound.sql"),
  "utf8",
);

describe("migration 20261230150000 task webhook outbound", () => {
  it("destinos e outbox com RLS admin; segredos sem grant authenticated", () => {
    expect(sql).toContain("task_webhook_destinations_admin_all");
    expect(sql).toContain("task_webhook_outbox_admin_select");
    expect(sql).toContain("REVOKE ALL ON TABLE public.task_webhook_destination_secrets FROM authenticated");
    expect(sql).toContain("REVOKE EXECUTE ON FUNCTION public.claim_task_webhook_outbox_batch");
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.claim_task_webhook_outbox_batch\(integer\) TO service_role/);
  });

  it("triggers em tasks e task_comments", () => {
    expect(sql).toContain("trg_task_webhook_outbox_tasks");
    expect(sql).toContain("trg_task_webhook_outbox_comments");
    expect(sql).toContain("task_status_is_done");
  });

  it("backoff em finish_task_webhook_outbox_delivery", () => {
    expect(sql).toContain("power(2, greatest(v_attempts, 1))");
    expect(sql).toMatch(/v_attempts >= 5[\s\S]*status = 'dead'/);
  });
});