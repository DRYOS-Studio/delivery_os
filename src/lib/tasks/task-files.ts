/** Arquivos privados de tarefa (DRY-291). Módulo puro: usado por servidor e UI. */
export const TASK_FILES_BUCKET = "task-comment-files";
export const MAX_TASK_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_TASK_FILES_PER_COMMENT = 5;
export const TASK_FILE_ACCEPT = ".png,.jpg,.jpeg,.webp,.gif,.pdf,.zip";
export type TaskFileMime =
  | "image/png" | "image/jpeg" | "image/webp" | "image/gif" | "application/pdf" | "application/zip";

const ascii = (b: Uint8Array, start: number, text: string): boolean =>
  [...text].every((c, i) => b[start + i] === c.charCodeAt(0));

/**
 * Valida a assinatura inicial do conteúdo — não confia em extensão nem no tipo do navegador.
 * Limite declarado: confirma o formato pelo cabeçalho; não é antivírus nem valida o arquivo inteiro.
 * SVG/HTML/texto são recusados.
 */
export function detectTaskFileMime(b: Uint8Array): TaskFileMime | null {
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (ascii(b, 0, "GIF87a") || ascii(b, 0, "GIF89a")) return "image/gif";
  if (ascii(b, 0, "RIFF") && ascii(b, 8, "WEBP")) return "image/webp";
  if (ascii(b, 0, "%PDF-")) return "application/pdf";
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && ((b[2] === 3 && b[3] === 4) || (b[2] === 5 && b[3] === 6))) return "application/zip";
  return null;
}

export function validateTaskUploadBatch(files: ReadonlyArray<{ name: string; size: number }>): string | null {
  if (files.length > MAX_TASK_FILES_PER_COMMENT) return `Envie no máximo ${MAX_TASK_FILES_PER_COMMENT} arquivos por comentário.`;
  for (const f of files) {
    if (f.size <= 0) return `“${safeDownloadName(f.name)}” está vazio.`;
    if (f.size > MAX_TASK_FILE_BYTES) return `“${safeDownloadName(f.name)}” passa de 5 MB.`;
  }
  return null;
}

export function safeDownloadName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "arquivo";
  const cleaned = base.replace(/[\u0000-\u001f\u007f"';]/g, "_").trim().slice(0, 180);
  return cleaned.length > 0 ? cleaned : "arquivo";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}
