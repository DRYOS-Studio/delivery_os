"use client";

import {
  discardTaskFilesAction,
  finalizeTaskFilesAction,
  prepareTaskFileUploadsAction,
} from "@/lib/actions/design-workbench";
import { createBrowserSupabase } from "@/lib/db/browser-client";
import type { TaskFilePurpose } from "@/lib/tasks/task-file-store";
import { TASK_FILES_BUCKET } from "@/lib/tasks/task-files";

export type BrowserUploadResult = { ok: true; ids: string[] } | { ok: false; error: string };

/**
 * Upload em duas fases: o servidor registra metadados pendentes (RLS de escrita), o navegador
 * envia direto ao bucket privado (a policy só aceita o caminho registrado pelo próprio usuário) e
 * o servidor confere tamanho + assinatura antes de liberar. Falha em qualquer passo descarta o lote.
 */
export async function uploadTaskFilesFromBrowser(
  taskId: string,
  purpose: TaskFilePurpose,
  commentId: string | null,
  files: File[],
): Promise<BrowserUploadResult> {
  if (files.length === 0) return { ok: true, ids: [] };
  const prepared = await prepareTaskFileUploadsAction(
    taskId, purpose, commentId, files.map((f) => ({ name: f.name, size: f.size, type: f.type })),
  );
  if (!prepared.ok) return { ok: false, error: prepared.error };
  const ids = prepared.data.map((p) => p.id);
  const discard = async (message: string): Promise<BrowserUploadResult> => {
    const cleaned = await discardTaskFilesAction(taskId, ids).catch(() => null);
    return { ok: false, error: cleaned?.ok ? message : `${message} A limpeza não foi confirmada; avise um admin.` };
  };
  const storage = createBrowserSupabase().storage.from(TASK_FILES_BUCKET);
  for (const [i, p] of prepared.data.entries()) {
    const file = files[i];
    if (!file) return discard("Arquivo ausente no envio.");
    const { error } = await storage.upload(p.path, file, { contentType: p.mime, upsert: false, cacheControl: "0" });
    if (error) return discard(`Falha ao enviar “${file.name}”: ${error.message}`);
  }
  const finalized = await finalizeTaskFilesAction(taskId, ids).catch(() => null);
  if (!finalized) return discard("Sem resposta ao confirmar os arquivos.");
  if (!finalized.ok) return { ok: false, error: finalized.error };
  return { ok: true, ids };
}
