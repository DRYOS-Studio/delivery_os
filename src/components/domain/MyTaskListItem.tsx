"use client";

import { CornerDownRight } from "lucide-react";
import Link from "next/link";
import { StatusLineControl } from "@/components/domain/StatusLineControl";
import { Pill, type PillVariant } from "@/components/ui/Pill";
import { useTaskStatusCatalog } from "@/components/domain/TaskStatusCatalogContext";
import type { CrossFrenteTaskRow } from "@/lib/db/queries/tasks";
import {
  dueBadge,
  type DueBadgeTone,
} from "@/lib/tasks/due-badge";
import { taskOpenHref } from "@/lib/tasks/tasks-view";
import { assigneeDisplayName } from "@/lib/utils/task-assignees";

type Props = {
  task: CrossFrenteTaskRow;
  showAssignee?: boolean;
  /** Query atual do /tasks: abre painel mantendo filtros. */
  currentQuery?: string;
  /** Quando definido, substitui `taskOpenHref` (ex.: painel na página da Operação). */
  resolveOpenHref?: (task: { id: string }) => string;
  /** AAAA-MM-DD (São Paulo) calculado no servidor — mesmo critério do Kanban. */
  today: string;
  isSubtask?: boolean;
  subtasks?: { done: number; total: number };
  stalledLabel?: string;
  /** Quando false, renderiza só o miolo (linha-mãe já tem `<li>` externo). */
  asListItem?: boolean;
};

function toneToPill(tone: DueBadgeTone): PillVariant {
  if (tone === "critical") return "critical";
  if (tone === "warning") return "warning";
  if (tone === "muted") return "neutral";
  return "neutral";
}

function formatShortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function TaskListItemBody({
  task,
  showAssignee,
  currentQuery,
  resolveOpenHref,
  today,
  isSubtask,
  subtasks,
  stalledLabel,
}: Omit<Props, "asListItem">) {
  const catalog = useTaskStatusCatalog();
  const badge = dueBadge(task.dueDate, task.status, today, catalog);
  const showSemPrazo =
    task.status !== "done" && task.dueDate === null && badge.tone === "muted";
  const titleStyle =
    task.status === "done" ? "line-through text-mute" : "text-ink";
  const assigneeLabel = showAssignee
    ? task.assignees.length > 0
      ? task.assignees.map(assigneeDisplayName).join(", ")
      : "Sem responsável"
    : null;
  const startLabel = task.startDate
    ? `início ${formatShortDate(task.startDate)}`
    : null;
  const openHref = resolveOpenHref
    ? resolveOpenHref(task)
    : taskOpenHref(task, currentQuery ?? "");
  const contextLabel = task.area?.name ?? task.frenteName ?? "—";

  return (
    <>
      <div className="shrink-0 pt-0.5">
        <StatusLineControl
          taskId={task.id}
          taskTitle={task.title}
          currentStatus={task.status}
          taskKind={task.taskKind}
        />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          {isSubtask && (
            <CornerDownRight
              className="w-3.5 h-3.5 text-mute-soft shrink-0"
              strokeWidth={1.75}
            />
          )}
          {task.taskKind === "design" && <Pill variant="sage">Design</Pill>}
          {task.area && <Pill variant="oak">{task.area.name}</Pill>}
          <Link
            href={openHref}
            scroll={false}
            className={`font-medium ${titleStyle} hover:underline truncate`}
          >
            {task.title}
          </Link>
        </div>
        <p className="font-mono text-[10px] text-mute-soft truncate mt-0.5">
          {task.clientName} · {task.operationName} · {contextLabel}
          {assigneeLabel ? ` · ${assigneeLabel}` : ""}
          {startLabel ? ` · ${startLabel}` : ""}
        </p>
        {!isSubtask && subtasks && subtasks.total > 0 && (
          <span className="font-mono text-[10px] text-mute-soft">
            {subtasks.done}/{subtasks.total} subtarefas
          </span>
        )}
      </div>
      <div className="shrink-0 flex flex-col items-end gap-1">
        {stalledLabel && <Pill variant="warning">{stalledLabel}</Pill>}
        {showSemPrazo ? (
          <Pill variant="neutral">Sem prazo</Pill>
        ) : badge.tone !== "muted" || task.dueDate ? (
          <Pill variant={toneToPill(badge.tone)}>{badge.label}</Pill>
        ) : null}
      </div>
    </>
  );
}

export function MyTaskListItem({
  task,
  showAssignee = false,
  currentQuery = "",
  resolveOpenHref,
  today,
  isSubtask = false,
  subtasks,
  stalledLabel,
  asListItem = true,
}: Props) {
  const rowCn = `flex items-start gap-3 px-4 py-3 border-b border-line last:border-b-0 ${
    isSubtask ? "bg-surface/40 md:pl-10" : ""
  }`;

  const body = (
    <TaskListItemBody
      task={task}
      showAssignee={showAssignee}
      currentQuery={currentQuery}
      {...(resolveOpenHref ? { resolveOpenHref } : {})}
      today={today}
      isSubtask={isSubtask}
      {...(subtasks ? { subtasks } : {})}
      {...(stalledLabel ? { stalledLabel } : {})}
    />
  );

  if (!asListItem) {
    return <div className={rowCn}>{body}</div>;
  }
  return <li className={rowCn}>{body}</li>;
}