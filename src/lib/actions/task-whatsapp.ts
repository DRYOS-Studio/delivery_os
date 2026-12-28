"use server";

import { type ActionResult, err, ok } from "@/lib/actions/_types";
import { requireUserAction } from "@/lib/auth/server";
import { getTask } from "@/lib/db/queries/tasks";
import {
  sendTaskChargeWhatsAppToAllAssignees,
  sendTaskChargeWhatsAppToPerson,
} from "@/lib/notifications/task-whatsapp";
import { isZernioWhatsAppConfigured } from "@/lib/notifications/zernio-config";

export async function sendTaskWhatsAppChargeAction(
  taskId: string,
  assigneePersonId?: string,
): Promise<
  ActionResult<{ sent: number; skipped: number; failed: number }>
> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;

  const task = await getTask(taskId);
  if (!task) return err("Tarefa não encontrada.", "not_found");

  if (task.assignees.length === 0) {
    return err("Tarefa sem responsável.", "no_assignee");
  }

  if (!isZernioWhatsAppConfigured()) {
    return err(
      "WhatsApp não configurado neste ambiente (ZERNIO_API_KEY / ZERNIO_WHATSAPP_ACCOUNT_ID).",
      "not_configured",
    );
  }

  if (assigneePersonId) {
    const allowed = task.assignees.some((a) => a.id === assigneePersonId);
    if (!allowed) {
      return err("Pessoa não é responsável desta tarefa.", "forbidden");
    }
    const r = await sendTaskChargeWhatsAppToPerson({
      taskId,
      personId: assigneePersonId,
    });
    if (r.skipped) {
      return ok({ sent: 0, skipped: 1, failed: 0 });
    }
    if (!r.ok) {
      return err(
        r.error === "no_whatsapp"
          ? "Responsável sem WhatsApp cadastrado."
          : "Falha ao enviar cobrança por WhatsApp.",
        "dispatch_failed",
      );
    }
    return ok({ sent: 1, skipped: 0, failed: 0 });
  }

  const batch = await sendTaskChargeWhatsAppToAllAssignees(taskId);
  if (batch.sent === 0 && batch.failed > 0) {
    return err(
      batch.errors[0] ?? "Falha ao enviar cobrança por WhatsApp.",
      "dispatch_failed",
    );
  }
  return ok({
    sent: batch.sent,
    skipped: batch.skipped,
    failed: batch.failed,
  });
}