"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, err, ok } from "@/lib/actions/_types";
import { requireAdminAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import { dispatchTaskWebhookBatch } from "@/lib/integrations/task-webhooks/dispatch";
import { createAdmin } from "@/lib/db/client";
import { validateWebhookDestinationUrl } from "@/lib/notifications/webhook-url-dns";
import {
  taskWebhookDestinationCreateSchema,
  taskWebhookDestinationSchema,
} from "@/lib/validators/task-webhook-destination";

function parseBool(raw: FormDataEntryValue | null): boolean {
  return raw === "on" || raw === "true" || raw === "1";
}

export async function createTaskWebhookDestinationAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = taskWebhookDestinationCreateSchema.safeParse({
    name: formData.get("name"),
    target_url: formData.get("target_url"),
    signing_secret: formData.get("signing_secret"),
    enabled: parseBool(formData.get("enabled")),
    event_task_created: parseBool(formData.get("event_task_created")),
    event_task_status_changed: parseBool(formData.get("event_task_status_changed")),
    event_task_completed: parseBool(formData.get("event_task_completed")),
    event_task_comment_added: parseBool(formData.get("event_task_comment_added")),
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const urlProblem = await validateWebhookDestinationUrl(parsed.data.target_url);
  if (urlProblem) {
    return err(`URL inválida: ${urlProblem}.`, "validation_failed");
  }

  const supabase = await createServer();
  const { data, error } = await supabase.rpc("create_task_webhook_destination", {
    p_name: parsed.data.name,
    p_target_url: parsed.data.target_url,
    p_signing_secret: parsed.data.signing_secret,
    p_enabled: parsed.data.enabled,
    p_event_task_created: parsed.data.event_task_created,
    p_event_task_status_changed: parsed.data.event_task_status_changed,
    p_event_task_completed: parsed.data.event_task_completed,
    p_event_task_comment_added: parsed.data.event_task_comment_added,
  });
  if (error) return err(error.message, "db_error");
  const row = data as { ok?: boolean; id?: string; code?: string };
  if (!row?.ok || !row.id) {
    return err(
      row?.code === "forbidden"
        ? "Sem permissão."
        : row?.code === "secret_too_short"
          ? "Segredo precisa ter pelo menos 16 caracteres."
          : "Falha ao criar destino.",
    );
  }

  revalidatePath("/admin/integrations");
  return ok({ id: row.id });
}

export async function updateTaskWebhookDestinationAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const id = String(formData.get("id") ?? "").trim();
  if (!id) return err("ID obrigatório.");

  const secretRaw = formData.get("signing_secret");
  const secret =
    typeof secretRaw === "string" && secretRaw.trim().length > 0
      ? secretRaw.trim()
      : undefined;

  const parsed = taskWebhookDestinationSchema.safeParse({
    name: formData.get("name"),
    target_url: formData.get("target_url"),
    signing_secret: secret,
    enabled: parseBool(formData.get("enabled")),
    event_task_created: parseBool(formData.get("event_task_created")),
    event_task_status_changed: parseBool(formData.get("event_task_status_changed")),
    event_task_completed: parseBool(formData.get("event_task_completed")),
    event_task_comment_added: parseBool(formData.get("event_task_comment_added")),
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const urlProblem = await validateWebhookDestinationUrl(parsed.data.target_url);
  if (urlProblem) {
    return err(`URL inválida: ${urlProblem}.`, "validation_failed");
  }

  const supabase = await createServer();
  const { data, error } = await supabase.rpc("update_task_webhook_destination", {
    p_id: id,
    p_name: parsed.data.name,
    p_target_url: parsed.data.target_url,
    p_enabled: parsed.data.enabled,
    p_event_task_created: parsed.data.event_task_created,
    p_event_task_status_changed: parsed.data.event_task_status_changed,
    p_event_task_completed: parsed.data.event_task_completed,
    p_event_task_comment_added: parsed.data.event_task_comment_added,
    p_signing_secret: secret ?? null,
  });
  if (error) return err(error.message, "db_error");
  const row = data as { ok?: boolean; id?: string; code?: string };
  if (!row?.ok) {
    return err(
      row?.code === "not_found"
        ? "Destino não encontrado."
        : row?.code === "secret_too_short"
          ? "Segredo precisa ter pelo menos 16 caracteres."
          : "Falha ao atualizar.",
    );
  }

  revalidatePath("/admin/integrations");
  return ok({ id });
}

export async function enqueueTaskWebhookTestAction(
  destinationId: string,
): Promise<ActionResult<{ outbox_id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = await createServer();
  const { data, error } = await supabase.rpc("enqueue_task_webhook_test", {
    p_destination_id: destinationId,
  });
  if (error) return err(error.message, "db_error");
  const row = data as { ok?: boolean; outbox_id?: string; code?: string };
  if (!row?.ok || !row.outbox_id) {
    return err(row?.code === "not_found" ? "Destino não encontrado." : "Falha no teste.");
  }

  const appBaseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  try {
    await dispatchTaskWebhookBatch(createAdmin(), { appBaseUrl, limit: 5 });
  } catch {
    /* cron retoma se falhar aqui */
  }

  revalidatePath("/admin/integrations");
  return ok({ outbox_id: row.outbox_id });
}