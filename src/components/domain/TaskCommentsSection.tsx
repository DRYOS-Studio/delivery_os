"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import {
  createTaskCommentAction,
  deleteTaskCommentAction,
  updateTaskCommentAction,
} from "@/lib/actions/comments";
import type { CommentRow } from "@/lib/db/queries/comments";
import type { WorkbenchFile } from "@/lib/db/queries/design-workbench";
import { Button } from "@/components/ui/Button";
import { MAX_TASK_FILES_PER_COMMENT, TASK_FILE_ACCEPT, formatFileSize, validateTaskUploadBatch } from "@/lib/tasks/task-files";
import { uploadTaskFilesFromBrowser } from "@/lib/tasks/upload-client";
import { formatDateTimeBR } from "@/lib/utils/date";
import { profileDisplayLabel } from "@/lib/utils/profile-display-label";

type Props = {
  taskId: string;
  comments: CommentRow[];
  currentUserId: string;
  isAdmin: boolean;
  /** Arquivos verificados por comentário (DRY-291). */
  commentFiles?: Record<string, WorkbenchFile[]>;
};

export function TaskCommentsSection({
  taskId,
  comments,
  currentUserId,
  isAdmin,
  commentFiles = {},
}: Props): React.JSX.Element {
  const router = useRouter();
  const createFormRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  async function onCreate(formData: FormData) {
    setError(null);
    const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    formData.delete("files");
    const batchError = validateTaskUploadBatch(files);
    if (batchError) { setError(batchError); return; }
    startTransition(async () => {
      const res = await createTaskCommentAction(taskId, formData);
      if (!res.ok) { setError(res.error); return; }
      if (files.length > 0) {
        const up = await uploadTaskFilesFromBrowser(taskId, "comment", res.data.id, files);
        if (!up.ok) {
          // Rollback: comentário sem os arquivos prometidos não fica publicado.
          const rollback = await deleteTaskCommentAction(res.data.id, taskId).catch(() => null);
          setError(rollback?.ok
            ? `Comentário não publicado: ${up.error}`
            : `${up.error} O comentário ficou publicado sem anexos; apague-o ou tente anexar de novo.`);
          router.refresh();
          return;
        }
      }
      createFormRef.current?.reset();
      router.refresh();
    });
  }

  async function onUpdate(commentId: string, formData: FormData) {
    setError(null);
    startTransition(async () => {
      const res = await updateTaskCommentAction(commentId, taskId, formData);
      if (!res.ok) setError(res.error);
      else {
        setEditingId(null);
        router.refresh();
      }
    });
  }

  async function onDelete(commentId: string) {
    setError(null);
    startTransition(async () => {
      const res = await deleteTaskCommentAction(commentId, taskId);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <section className="mt-9">
      <h2 className="font-display text-lg text-ink font-semibold mb-4">
        Comentários
      </h2>

      {error && (
        <p className="text-sm text-critical mb-3" role="alert">
          {error}
        </p>
      )}

      <ul className="space-y-3 mb-4">
        {comments.map((c) => {
          const canEdit = c.authorId === currentUserId || isAdmin;
          return (
            <li
              key={c.id}
              className="border border-line rounded p-3 bg-card text-sm"
            >
              <div className="flex flex-wrap justify-between gap-2 mb-2">
                <span className="font-medium text-ink">
                  {profileDisplayLabel(c.authorName, c.authorId)}
                </span>
                <time className="font-mono text-[11px] text-mute" dateTime={c.createdAt}>
                  {formatDateTimeBR(c.createdAt)}
                  {c.updatedAt !== c.createdAt ? " · editado" : ""}
                </time>
              </div>
              {editingId === c.id ? (
                <form
                  action={(fd) => onUpdate(c.id, fd)}
                  className="space-y-2"
                >
                  <textarea
                    name="body"
                    defaultValue={c.body}
                    rows={4}
                    className="w-full rounded border border-line bg-cream-paper px-3 py-2 text-sm text-ink"
                    required
                  />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={pending}>
                      Salvar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingId(null)}
                    >
                      Cancelar
                    </Button>
                  </div>
                </form>
              ) : (
                <p className="text-ink-soft whitespace-pre-wrap break-words">{c.body}</p>
              )}
              {(commentFiles[c.id] ?? []).length > 0 ? (
                <ul className="mt-2 flex flex-col gap-1">
                  {(commentFiles[c.id] ?? []).map((f) => (
                    <li key={f.id} className="min-w-0">
                      <a href={`/api/tasks/${taskId}/files/${f.id}`} download className="text-oak hover:underline break-all text-xs">
                        {f.filename} <span className="font-mono text-[10px] text-mute">{formatFileSize(f.sizeBytes)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
              {canEdit && editingId !== c.id && (
                <div className="flex gap-2 mt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditingId(c.id)}
                  >
                    Editar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-critical"
                    onClick={() => {
                      if (globalThis.confirm("Apagar este comentário?")) {
                        void onDelete(c.id);
                      }
                    }}
                  >
                    Apagar
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <form ref={createFormRef} action={onCreate} className="space-y-2">
        <label htmlFor={`task-comment-${taskId}`} className="sr-only">
          Novo comentário
        </label>
        <textarea
          id={`task-comment-${taskId}`}
          name="body"
          rows={3}
          placeholder="Escreva um comentário…"
          className="w-full rounded border border-line bg-cream-paper px-3 py-2 text-sm text-ink"
        />
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`task-comment-files-${taskId}`} className="font-mono text-[10px] text-mute uppercase">
            Arquivos (até {MAX_TASK_FILES_PER_COMMENT}, 5 MB cada: PNG, JPG, WebP, GIF, PDF, ZIP)
          </label>
          <input id={`task-comment-files-${taskId}`} name="files" type="file" multiple accept={TASK_FILE_ACCEPT} disabled={pending} className="min-w-0 max-w-full text-xs" />
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Enviando…" : "Comentar"}
        </Button>
      </form>
    </section>
  );
}
