import { detectTaskFileMime, safeDownloadName, validateTaskUploadBatch, type TaskFileMime } from "@/lib/tasks/task-files";

export type TaskFilePurpose = "comment" | "reference" | "delivery";
type DbError = { message: string } | null;

/** Porta estreita sobre o cliente Supabase do USUÁRIO (RLS); nunca service_role. */
export type TaskFileStoreClient = {
  deleteFiles: (ids: string[]) => Promise<{ error: DbError; count: number }>;
  remove: (paths: string[]) => Promise<{ error: DbError; count: number }>;
};
export type StoredTaskFile = { id: string; storagePath: string };

const EXT_MIME: Record<string, TaskFileMime> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  gif: "image/gif", pdf: "application/pdf", zip: "application/zip",
};
const ZIP_ALIASES = new Set(["application/zip", "application/x-zip-compressed", "application/x-zip", ""]);

/**
 * Pré-validação (antes de gravar metadados): contagem, 5 MiB, extensão e tipo declarado coerentes.
 * Não é a validação final — o conteúdo real é conferido por `verifyTaskFileBytes` após o upload.
 */
export function planTaskFileUploads(
  files: ReadonlyArray<{ name: string; size: number; type: string }>,
): { ok: true; files: Array<{ name: string; size: number; mime: TaskFileMime }> } | { ok: false; error: string } {
  const batch = validateTaskUploadBatch(files);
  if (batch) return { ok: false, error: batch };
  const planned: Array<{ name: string; size: number; mime: TaskFileMime }> = [];
  for (const f of files) {
    const name = safeDownloadName(f.name);
    const ext = name.includes(".") ? (name.split(".").pop()?.toLowerCase() ?? "") : "";
    const mime = EXT_MIME[ext];
    const declaredOk = mime === "application/zip" ? ZIP_ALIASES.has(f.type) : f.type === mime;
    if (!mime || !declaredOk) {
      return { ok: false, error: `“${name}” não é PNG, JPG, WebP, GIF, PDF ou ZIP. SVG não é aceito.` };
    }
    planned.push({ name, size: f.size, mime });
  }
  return { ok: true, files: planned };
}

/** Confere o objeto realmente armazenado contra os metadados. null = válido. */
export function verifyTaskFileBytes(bytes: Uint8Array, expected: { size: number; mime: string }): string | null {
  if (bytes.length !== expected.size) return "O tamanho do arquivo enviado não confere.";
  if (detectTaskFileMime(bytes) !== expected.mime) return "O conteúdo do arquivo não corresponde ao tipo permitido.";
  return null;
}

/** Remove objetos primeiro e depois metadados; só confirma com os efeitos verificados. */
export async function removeStoredTaskFiles(
  client: TaskFileStoreClient,
  files: StoredTaskFile[],
  opts: { allowMissingObjects?: boolean } = {},
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (files.length === 0) return { ok: true };
  const rm = await client.remove(files.map((f) => f.storagePath));
  if (rm.error || (!opts.allowMissingObjects && rm.count !== files.length)) {
    return { ok: false, error: "Não foi possível remover os arquivos; nada mais foi apagado." };
  }
  const del = await client.deleteFiles(files.map((f) => f.id));
  if (del.error || del.count !== files.length) {
    return { ok: false, error: "Arquivos removidos, mas os registros não foram confirmados; avise um admin." };
  }
  return { ok: true };
}
