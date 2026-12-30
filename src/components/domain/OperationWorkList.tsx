"use client";

import Link from "next/link";
import { TasksListGrouped } from "@/components/domain/TasksListGrouped";
import type { CrossFrenteTaskRow } from "@/lib/db/queries/tasks";
import { TASKS_PAGE_LIMIT } from "@/lib/tasks/tasks-page-limit";
import { operationOpenTasksListHref } from "@/lib/tasks/operation-delivery-task-panel";
import { operationTaskOpenHref } from "@/lib/tasks/tasks-view";
import type { TasksListPresentation } from "@/lib/tasks/tasks-list-present";

type Props = {
  operationId: string;
  clientId: string;
  panelQuery: string;
  tasks: CrossFrenteTaskRow[];
  listTotal: number;
  presentation: TasksListPresentation;
  today: string;
};

export function OperationWorkList({
  operationId,
  clientId,
  panelQuery,
  tasks,
  listTotal,
  presentation,
  today,
}: Props): React.JSX.Element {
  const truncated = listTotal > tasks.length;
  const resolveOpenHref = (task: { id: string }) =>
    operationTaskOpenHref(task.id, operationId, panelQuery);
  const tasksHref = operationOpenTasksListHref(operationId, clientId);

  if (tasks.length === 0) {
    return (
      <div className="bg-card border border-line rounded p-7 text-center mb-7">
        <p className="font-body text-sm text-mute">
          Nenhuma tarefa aberta nesta Operação.
        </p>
        <Link
          href={tasksHref}
          className="inline-block mt-3 text-sm text-oak hover:underline"
        >
          Ver todas em Tarefas
        </Link>
      </div>
    );
  }

  return (
    <section
      className="mb-7"
      aria-labelledby="operation-work-heading"
      data-task-list-region
    >
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <h2
          id="operation-work-heading"
          tabIndex={-1}
          className="font-display text-lg text-ink font-semibold"
        >
          Trabalho em aberto
        </h2>
        <Link
          href={tasksHref}
          className="text-sm text-oak hover:underline shrink-0"
        >
          Abrir em Tarefas
        </Link>
      </div>
      <div className="bg-card border border-line rounded shadow-sm overflow-hidden">
        <ul>
          <TasksListGrouped
            filter="open"
            executionTasks={presentation.executionTasks}
            executionSections={presentation.executionSections}
            waitingClientTasks={presentation.waitingClientTasks}
            expandWaitingClient={false}
            subtaskTotals={presentation.subtaskTotals}
            stalledLabelByTaskId={presentation.stalledLabelByTaskId}
            showAssignee
            currentQuery={panelQuery}
            resolveOpenHref={resolveOpenHref}
            today={today}
          />
          {truncated ? (
            <li className="text-xs text-mute font-mono px-4 py-2 border-t border-line">
              Mostrando {TASKS_PAGE_LIMIT} de {listTotal}.{" "}
              <Link href={tasksHref} className="text-oak hover:underline">
                Ver o resto em Tarefas
              </Link>
            </li>
          ) : null}
        </ul>
      </div>
    </section>
  );
}