"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, err, ok } from "@/lib/actions/_types";
import { requireUserAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import { removeStoredTaskFiles, planTaskFileUploads, verifyTaskFileBytes, type TaskFilePurpose, type TaskFileStoreClient } from "@/lib/tasks/task-file-store";
import { TASK_FILES_BUCKET } from "@/lib/tasks/task-files";
import { scheduleTaskWebhookDispatchAfter } from "@/lib/integrations/task-webhooks/schedule-dispatch";

type Supabase = Awaited<ReturnType<typeof createServer>>;
type RpcError = { code?: string; message: string };

const uuid = z.string().uuid();
const reasonSchema = z.string().trim().min(2, "Informe o motivo (mínimo 2 caracteres).").max(2000, "Motivo muito longo.");
const referenceSchema = z.object({
  url: z.string().trim().max(2000).url("Link inválido.").refine((u) => /^https?:\/\//i.test(u), "Use um link http ou https."),
  label: z.string().trim().min(1, "Informe um nome.").max(200),
});

const deliveryLinkSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "Informe o link da entrega.")
    .max(2000)
    .regex(/^https?:\/\/[^\s<>"]+$/i, "Use um link http ou https sem espaços."),
  description: z.string().trim().max(5000).optional(),
  note: z.string().max(2000).optional(),
});

function revalidateTask(taskId: string): void {
  revalidatePath(`/tasks/${taskId}`);
  revalidatePath("/tasks");
}

/** Recusas conhecidas do banco viram códigos que a UI trata; nunca sucesso implícito. */
function rpcErr(error: RpcError): ActionResult<never> {
  if (error.code === "40001") return err(error.message, "state_conflict");
  if (error.code === "42501") return err(error.message, "forbidden");
  if (error.code === "23514" || error.code === "22023") return err(error.message, "validation_failed");
  return err(`Não foi possível concluir: ${error.message}`, "db_error");
}

async function fileStore(supabase: Supabase): Promise<TaskFileStoreClient> {
  return {
    remove: async (paths) => {
      const { data, error } = await supabase.storage.from(TASK_FILES_BUCKET).remove(paths);
      return { error, count: data?.length ?? 0 };
    },
    deleteFiles: async (ids) => {
      const { data, error } = await supabase.from("task_files").delete().in("id", ids).select("id");
      return { error, count: data?.length ?? 0 };
    },
  };
}

export type PreparedUpload = { id: string; path: string; mime: string };

/** Fase 1: valida e registra metadados pendentes que autorizam o upload direto ao Storage privado. */
export async function prepareTaskFileUploadsAction(
  taskId: string,
  purpose: TaskFilePurpose,
  commentId: string | null,
  files: Array<{ name: string; size: number; type: string }>,
): Promise<ActionResult<PreparedUpload[]>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  if (!uuid.safeParse(taskId).success || (commentId !== null && !uuid.safeParse(commentId).success)) return err("Tarefa inválida.", "validation_failed");
  if (!["comment", "reference", "delivery"].includes(purpose) || (purpose === "comment") !== (commentId !== null)) {
    return err("Destino do arquivo inválido.", "validation_failed");
  }
  if (purpose !== "comment" && files.length !== 1) return err("Envie um arquivo por vez.", "validation_failed");
  const plan = planTaskFileUploads(files);
  if (!plan.ok) return err(plan.error, "validation_failed");
  const rows = plan.files.map((f) => {
    const id = crypto.randomUUID();
    return { id, task_id: taskId, comment_id: commentId, purpose, storage_path: `${taskId}/${id}`, filename: f.name, mime_type: f.mime, size_bytes: f.size };
  });
  const supabase = await createServer();
  const { data, error } = await supabase.from("task_files").insert(rows).select("id, storage_path, mime_type");
  if (error) return rpcErr(error);
  if (!data || data.length !== rows.length) return err("Os arquivos não foram registrados. Nada foi enviado.", "not_updated");
  return ok(data.map((r) => ({ id: r.id, path: r.storage_path, mime: r.mime_type })));
}

/** Descarta arquivos pendentes (falha no navegador): remove objetos e metadados, confirmando os efeitos. */
export async function discardTaskFilesAction(taskId: string, fileIds: string[]): Promise<ActionResult<{ count: number }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  if (fileIds.length === 0) return ok({ count: 0 });
  const supabase = await createServer();
  const { data, error } = await supabase.from("task_files").select("id, storage_path").eq("task_id", taskId).in("id", fileIds);
  if (error) return rpcErr(error);
  const files = (data ?? []).map((f) => ({ id: f.id, storagePath: f.storage_path }));
  const removed = await removeStoredTaskFiles(await fileStore(supabase), files, { allowMissingObjects: true });
  if (!removed.ok) return err(removed.error, "cleanup_failed");
  return ok({ count: files.length });
}

/**
 * Fase 2: baixa cada objeto com a sessão do usuário, confere tamanho e assinatura binária e só então
 * marca como verificado. Qualquer divergência remove TODOS os arquivos do lote.
 */
export async function finalizeTaskFilesAction(taskId: string, fileIds: string[]): Promise<ActionResult<{ ids: string[] }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  if (fileIds.length === 0 || fileIds.length > 5) return err("Lote de arquivos inválido.", "validation_failed");
  const supabase = await createServer();
  const { data, error } = await supabase.from("task_files").select("*").eq("task_id", taskId).in("id", fileIds);
  if (error) return rpcErr(error);
  const rows = data ?? [];
  const cleanup = async (message: string): Promise<ActionResult<never>> => {
    const removed = await removeStoredTaskFiles(await fileStore(supabase), rows.map((r) => ({ id: r.id, storagePath: r.storage_path })), { allowMissingObjects: true });
    return err(removed.ok ? message : `${message} ${removed.error}`, removed.ok ? "validation_failed" : "cleanup_failed");
  };
  if (rows.length !== fileIds.length) return cleanup("Arquivo não encontrado para confirmação.");
  for (const row of rows) {
    const { data: blob, error: dlErr } = await supabase.storage.from(TASK_FILES_BUCKET).download(row.storage_path);
    if (dlErr || !blob) return cleanup(`“${row.filename}” não chegou ao armazenamento.`);
    const problem = verifyTaskFileBytes(new Uint8Array(await blob.arrayBuffer()), { size: row.size_bytes, mime: row.mime_type });
    if (problem) return cleanup(`“${row.filename}”: ${problem}`);
  }
  for (const row of rows) {
    const { data: done, error: finErr } = await supabase.rpc("finalize_task_file", { p_file_id: row.id, p_mime: row.mime_type, p_size: row.size_bytes });
    if (finErr || !done) return cleanup(finErr?.message ?? "Arquivo não confirmado.");
  }
  revalidateTask(taskId);
  return ok({ ids: rows.map((r) => r.id) });
}

export async function registerDeliveryVersionByLinkAction(
  taskId: string,
  deliveryUrl: string,
  deliveryDescription: string,
  note: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  const parsed = deliveryLinkSchema.safeParse({ url: deliveryUrl, description: deliveryDescription || undefined, note: note || undefined });
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? "Entrega inválida.", "validation_failed");
  const description = parsed.data.description?.trim();
  const supabase = await createServer();
  const { data, error } = await supabase.rpc("register_design_delivery_version", {
    p_task_id: taskId,
    p_delivery_url: parsed.data.url,
    p_delivery_description: description && description.length > 0 ? description : null,
    p_note: parsed.data.note?.trim() || null,
  });
  if (error || !data) return error ? rpcErr(error) : err("A versão não foi registrada.", "not_updated");
  revalidateTask(taskId);
  scheduleTaskWebhookDispatchAfter();
  return ok({ id: data });
}

export async function createDeliveryVersionAction(taskId: string, fileId: string, note: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  if (note.length > 2000) return err("Nota da versão muito longa.", "validation_failed");
  const supabase = await createServer();
  const { data, error } = await supabase.rpc("create_design_delivery_version", { p_task_id: taskId, p_file_id: fileId, p_note: note.trim() || null });
  if (error || !data) {
    await discardTaskFilesAction(taskId, [fileId]);
    return error ? rpcErr(error) : err("A versão não foi registrada.", "not_updated");
  }
  revalidateTask(taskId);
  return ok({ id: data });
}

export async function submitDesignReviewAction(taskId: string): Promise<ActionResult<{ versionId: string }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  const supabase = await createServer();
  const { data, error } = await supabase.rpc("submit_design_review", { p_task_id: taskId });
  if (error) return rpcErr(error);
  if (!data) return err("O envio para revisão não foi confirmado.", "not_updated");
  revalidateTask(taskId);
  scheduleTaskWebhookDispatchAfter();
  return ok({ versionId: data });
}

export async function decideDesignReviewAction(
  taskId: string,
  versionId: string,
  decision: "approved" | "changes_requested",
  reason: string,
): Promise<ActionResult<{ eventId: string }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  const parsed = reasonSchema.safeParse(reason);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? "Motivo inválido.", "validation_reason");
  if (decision !== "approved" && decision !== "changes_requested") return err("Decisão inválida.", "validation_failed");
  const supabase = await createServer();
  const { data, error } = await supabase.rpc("decide_design_review", { p_task_id: taskId, p_version_id: versionId, p_decision: decision, p_reason: parsed.data });
  if (error) return rpcErr(error);
  if (!data) return err("A decisão não foi confirmada.", "not_updated");
  revalidateTask(taskId);
  scheduleTaskWebhookDispatchAfter();
  return ok({ eventId: data });
}

export async function addDesignReferenceAction(taskId: string, url: string, label: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  const parsed = referenceSchema.safeParse({ url, label });
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? "Referência inválida.", "validation_failed");
  const supabase = await createServer();
  const { data, error } = await supabase.from("task_design_references").insert({ task_id: taskId, url: parsed.data.url, label: parsed.data.label }).select("id").maybeSingle();
  if (error) return rpcErr(error);
  if (!data) return err("A referência não foi salva.", "not_updated");
  revalidateTask(taskId);
  return ok({ id: data.id });
}

export async function deleteDesignReferenceAction(taskId: string, referenceId: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  const supabase = await createServer();
  const { data, error } = await supabase.from("task_design_references").delete().eq("id", referenceId).eq("task_id", taskId).select("id").maybeSingle();
  if (error) return rpcErr(error);
  if (!data) return err("A referência não foi removida (sem permissão ou já removida).", "not_updated");
  revalidateTask(taskId);
  return ok({ id: data.id });
}

export async function addChecklistItemAction(taskId: string, label: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  const clean = label.trim();
  if (clean.length < 1 || clean.length > 300) return err("Item deve ter de 1 a 300 caracteres.", "validation_failed");
  const supabase = await createServer();
  const { data, error } = await supabase.from("task_checklist_items").insert({ task_id: taskId, label: clean }).select("id").maybeSingle();
  if (error) return rpcErr(error);
  if (!data) return err("O item não foi salvo.", "not_updated");
  revalidateTask(taskId);
  return ok({ id: data.id });
}

export async function toggleChecklistItemAction(taskId: string, itemId: string, done: boolean): Promise<ActionResult<{ id: string }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  const supabase = await createServer();
  const { data, error } = await supabase.from("task_checklist_items").update({ done }).eq("id", itemId).eq("task_id", taskId).select("id").maybeSingle();
  if (error) return rpcErr(error);
  if (!data) return err("O item não foi alterado.", "not_updated");
  revalidateTask(taskId);
  return ok({ id: data.id });
}

export async function deleteChecklistItemAction(taskId: string, itemId: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  const supabase = await createServer();
  const { data, error } = await supabase.from("task_checklist_items").delete().eq("id", itemId).eq("task_id", taskId).select("id").maybeSingle();
  if (error) return rpcErr(error);
  if (!data) return err("O item não foi removido.", "not_updated");
  revalidateTask(taskId);
  return ok({ id: data.id });
}
