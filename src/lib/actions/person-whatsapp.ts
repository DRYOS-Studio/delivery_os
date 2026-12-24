"use server";

import { type ActionResult, err, ok } from "@/lib/actions/_types";
import { requireUserAction } from "@/lib/auth/server";
import { sendPersonOverdueWhatsAppBatch } from "@/lib/notifications/task-whatsapp";
import { isZernioWhatsAppConfigured } from "@/lib/notifications/zernio-config";

export async function sendPersonOverdueWhatsAppChargeAction(
  personId: string,
): Promise<
  ActionResult<{ template: string | undefined }>
> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;

  if (!isZernioWhatsAppConfigured()) {
    return err(
      "WhatsApp não configurado neste ambiente (ZERNIO_API_KEY / ZERNIO_WHATSAPP_ACCOUNT_ID).",
      "not_configured",
    );
  }

  const result = await sendPersonOverdueWhatsAppBatch(personId);
  if (result.skipped) {
    return ok({ template: result.template });
  }
  if (!result.ok) {
    if (result.error === "no_overdue") {
      return err("Nenhuma tarefa atrasada para esta pessoa.", "no_overdue");
    }
    if (result.error === "no_whatsapp") {
      return err("Pessoa sem WhatsApp cadastrado.", "no_whatsapp");
    }
    return err("Falha ao enviar cobrança por WhatsApp.", "dispatch_failed");
  }
  return ok({ template: result.template });
}