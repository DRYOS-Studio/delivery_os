import { after } from "next/server";
import { createAdmin } from "@/lib/db/client";
import { dispatchTaskWebhookBatch } from "@/lib/integrations/task-webhooks/dispatch";

/** Ferramentas MCP que mutam tarefa/comentário e devem disparar outbox logo após a resposta. */
export const TASK_WEBHOOK_DISPATCH_MCP_TOOLS = new Set([
  "create_task",
  "update_task",
  "create_area_task",
  "add_task_comment",
  "change_task_status",
  "apply_task_template",
  "promote_meeting_next_step_to_task",
  "register_design_delivery_version",
]);

/** Teto de entregas por disparo; o tempo é limitado por TASK_WEBHOOK_START_BUDGET_MS. */
const DISPATCH_BATCH_LIMIT = 15;

/** Despacho assíncrono pós-resposta (mutação de tarefa/comentário). Não bloqueia a action. */
export function scheduleTaskWebhookDispatchAfter(): void {
  const run = async () => {
    try {
      const appBaseUrl =
        process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
      await dispatchTaskWebhookBatch(createAdmin(), {
        appBaseUrl,
        limit: DISPATCH_BATCH_LIMIT,
      });
    } catch {
      /* pg_cron / cron diário retomam */
    }
  };

  try {
    after(run);
  } catch {
    /* fora de request scope (vitest, scripts) — cron cobre */
  }
}