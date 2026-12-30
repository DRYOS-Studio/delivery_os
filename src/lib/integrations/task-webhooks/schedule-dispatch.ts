import { after } from "next/server";
import { createAdmin } from "@/lib/db/client";
import { dispatchTaskWebhookBatch } from "@/lib/integrations/task-webhooks/dispatch";

/** Despacho assíncrono pós-resposta (mutação de tarefa/comentário). Não bloqueia a action. */
export function scheduleTaskWebhookDispatchAfter(): void {
  const run = async () => {
    try {
      const appBaseUrl =
        process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
      await dispatchTaskWebhookBatch(createAdmin(), { appBaseUrl, limit: 40 });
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