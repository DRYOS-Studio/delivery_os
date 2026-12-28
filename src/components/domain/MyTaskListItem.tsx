import { CornerDownRight } from "lucide-react";
import Link from "next/link";
import { StatusCycleButton } from "@/components/domain/StatusCycleButton";
import { Pill, type PillVariant } from "@/components/ui/Pill";
import type { CrossFrenteTaskRow } from "@/lib/db/queries/tasks";
import { taskOpenHref } from "@/lib/tasks/tasks-view";
import { assigneeDisplayName } from "@/lib/utils/task-assignees";

type Props = {
  task: CrossFrenteTaskRow;
  showAssignee?: boolean;
  /** Query atual do /tasks: Design abre a bancada em painel mantendo filtros. */
  currentQuery?: string;
  isSubtask?: boolean;
  subtasks?: { done: number; total: number };
  stalledLabel?: string;
  /** Quando false, renderiza só o miolo (linha-mãe já tem `<li>` externo). */
  asListItem?: boolean;
};

function dueDatePill(
  dueDate: string | null,
  status: CrossFrenteTaskRow["status"],
): { text: string; variant: PillVariant } | null {
  if (!dueDate) return null;
  if (status === "done") return null;
  const due = new Date(`${dueDate}T23:59:59`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.floor((due.getTime() - today.getTime()) / 86_400_000);
  if (diffDays < 0)
    return { text: `Atrasada ${Math.abs(diffDays)}d`, variant: "critical" };
  if (diffDays === 0) return { text: "Hoje", variant: "warning" };
  if (diffDays <= 3) return { text: `Em ${diffDays}d`, variant: "oak" };
  return { text: formatShortDate(dueDate), variant: "neutral" };
}

function formatShortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export function MyTaskListItem({
  task,
  showAssignee = false,
  currentQuery = "",
  isSubtask = false,
  subtasks,
  stalledLabel,
  asListItem = true,
}: Props) {
  const duePill = dueDatePill(task.dueDate, task.status);
  const showSemPrazo =
    task.status !== "done" && task.dueDate === null && duePill === null;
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
  // Tarefa de área não tem Frente → edita pela rota de área.
  const editHref = taskOpenHref(task, currentQuery);
  const contextLabel = task.area?.name ?? task.frenteName ?? "—";

  const rowCn = `flex items-start gap-3 px-4 py-3 border-b border-line last:border-b-0 ${
    isSubtask ? "bg-surface/40 md:pl-10" : ""
  }`;

  const body = (
    <>
      <div className="shrink-0 pt-0.5">
        <StatusCycleButton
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
            href={editHref}
            scroll={task.taskKind !== "design"}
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
        ) : duePill ? (
          <Pill variant={duePill.variant}>{duePill.text}</Pill>
        ) : null}
      </div>
    </>
  );

  if (!asListItem) {
    return <div className={rowCn}>{body}</div>;
  }
  return <li className={rowCn}>{body}</li>;
}
