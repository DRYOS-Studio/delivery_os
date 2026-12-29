"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { TaskCommentsSection } from "@/components/domain/TaskCommentsSection";
import { TaskStatusSelect } from "@/components/domain/TaskStatusSelect";
import { StatusLineControl } from "@/components/domain/StatusLineControl";
import { useTaskStatusCatalog } from "@/components/domain/TaskStatusCatalogContext";
import { Pill } from "@/components/ui/Pill";
import { MultiSelect } from "@/components/ui/MultiSelect";
import {
  changeTaskStatusAction,
  updateTaskAssigneesAction,
  updateTaskDueDateAction,
} from "@/lib/actions/tasks";
import type { CommentRow } from "@/lib/db/queries/comments";
import type { WorkbenchFile } from "@/lib/db/queries/design-workbench";
import type { TaskRow } from "@/lib/db/queries/tasks";
import { taskEditHref } from "@/lib/tasks/tasks-view";
import { statusLabel } from "@/lib/tasks/task-status-catalog";
import type { TaskAssigneeOption } from "@/lib/utils/task-assignees";
import { assigneeDisplayName } from "@/lib/utils/task-assignees";
import { cn } from "@/lib/utils/cn";

type Props = {
  task: TaskRow;
  assigneeOptions: TaskAssigneeOption[];
  subtasks: TaskRow[];
  comments: CommentRow[];
  commentFiles: Record<string, WorkbenchFile[]>;
  currentUserId: string;
  isAdmin: boolean;
  closeHref: string;
};

const fieldLabel =
  "text-xs font-mono uppercase tracking-wide text-mute mb-1 block";
const inputCn =
  "w-full bg-card border border-line rounded px-3 py-2 text-sm text-ink-soft focus:outline-none focus:border-line-strong disabled:opacity-50";

export function TaskGeneralPanel({
  task: initialTask,
  assigneeOptions,
  subtasks,
  comments,
  commentFiles,
  currentUserId,
  isAdmin,
  closeHref,
}: Props): React.JSX.Element {
  const catalog = useTaskStatusCatalog();
  const router = useRouter();
  const [status, setStatus] = useState(initialTask.status);
  const [dueDate, setDueDate] = useState(initialTask.dueDate ?? "");
  const [assigneeIds, setAssigneeIds] = useState(
    initialTask.assignees.map((a) => a.id),
  );
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [saving, setSaving] = useState<"status" | "due" | "assignees" | null>(
    null,
  );

  useEffect(() => {
    setStatus(initialTask.status);
  }, [initialTask.id, initialTask.status]);

  const editHref = taskEditHref(initialTask);

  async function onStatusChange(next: string) {
    if (next === status) return;
    setFieldError(null);
    const prev = status;
    setStatus(next);
    setSaving("status");
    const result = await changeTaskStatusAction(initialTask.id, next);
    setSaving(null);
    if (!result.ok) {
      setStatus(prev);
      setFieldError(result.error);
      return;
    }
    router.refresh();
  }

  async function onDueBlur() {
    const normalized = dueDate.trim() === "" ? null : dueDate.trim();
    const current = initialTask.dueDate ?? null;
    if (normalized === current) return;
    setFieldError(null);
    setSaving("due");
    const result = await updateTaskDueDateAction(initialTask.id, normalized);
    setSaving(null);
    if (!result.ok) {
      setDueDate(initialTask.dueDate ?? "");
      setFieldError(result.error);
      return;
    }
    router.refresh();
  }

  async function onAssigneesChange(next: string[]) {
    setAssigneeIds(next);
    setFieldError(null);
    setSaving("assignees");
    const allowed = new Set(assigneeOptions.map((o) => o.id));
    const filtered = next.filter((id) => allowed.has(id));
    const result = await updateTaskAssigneesAction(initialTask.id, filtered);
    setSaving(null);
    if (!result.ok) {
      setAssigneeIds(initialTask.assignees.map((a) => a.id));
      setFieldError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {initialTask.area ? (
            <p className="font-mono text-[10px] uppercase tracking-wide text-mute mb-1">
              {initialTask.area.name}
            </p>
          ) : null}
          <h2 className="font-display text-xl text-ink font-semibold break-words">
            {initialTask.title}
          </h2>
        </div>
        <Link
          href={closeHref}
          scroll={false}
          className="shrink-0 p-2 rounded text-mute hover:text-ink hover:bg-surface"
          aria-label="Fechar painel"
        >
          <X className="w-5 h-5" strokeWidth={1.75} />
        </Link>
      </div>

      {fieldError ? (
        <p className="text-sm text-critical" role="alert">
          {fieldError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-start">
        <div className="flex sm:flex-col items-center gap-2">
          <StatusLineControl
            taskId={initialTask.id}
            taskTitle={initialTask.title}
            currentStatus={status}
            taskKind={initialTask.taskKind}
            onStatusCommitted={(next) => setStatus(next)}
          />
          <span className="text-xs text-mute font-body">
            {statusLabel(status, catalog)}
          </span>
        </div>
        <div className="space-y-4">
          <label className="block">
            <span className={fieldLabel}>Status</span>
            <TaskStatusSelect
              value={status}
              onChange={(v) => void onStatusChange(v)}
              disabled={saving !== null}
              className={inputCn}
              includeInactiveKey={status}
            />
          </label>
          <label className="block">
            <span className={fieldLabel}>Prazo</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              onBlur={() => void onDueBlur()}
              disabled={saving === "due"}
              className={inputCn}
            />
          </label>
          <div>
            <span className={fieldLabel}>Responsáveis</span>
            <MultiSelect
              options={assigneeOptions}
              value={assigneeIds}
              onChange={(v) => void onAssigneesChange(v)}
              disabled={saving === "assignees"}
              placeholder="Selecione…"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href={editHref} className="text-sm text-oak underline">
          Editar tarefa completa
        </Link>
      </div>

      {subtasks.length > 0 ? (
        <section>
          <h3 className="font-display text-lg text-ink font-semibold mb-3">
            Subtarefas
          </h3>
          <ul className="bg-card border border-line rounded divide-y divide-line">
            {subtasks.map((s) => (
              <li
                key={s.id}
                className="px-4 py-2 flex items-center justify-between gap-2 text-sm"
              >
                <span
                  className={cn(
                    s.status === "done" && "line-through text-mute",
                  )}
                >
                  {s.title}
                </span>
                <Pill variant="neutral">
                  {s.assignees.map(assigneeDisplayName).join(", ") || "—"}
                </Pill>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <TaskCommentsSection
        taskId={initialTask.id}
        comments={comments}
        currentUserId={currentUserId}
        isAdmin={isAdmin}
        commentFiles={commentFiles}
      />
    </div>
  );
}