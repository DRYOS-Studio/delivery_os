"use client";

import { TasksListGrouped } from "@/components/domain/TasksListGrouped";
import {
  TaskListInlineCreate,
  type InlineCreateContext,
} from "@/components/domain/TaskListInlineCreate";
import { useTasksListInlineCreate } from "@/components/domain/TasksListInlineCreateContext";
import { TasksToolbar } from "@/components/domain/TasksToolbar";
import type { TaskScopeFilterOptions } from "@/lib/db/queries/task-scope-filters";
import type { InternalPersonItem } from "@/lib/db/queries/persons";
import type { TaskAssigneeOption } from "@/lib/utils/task-assignees";
import type { CrossFrenteTaskRow, TaskListFilter } from "@/lib/db/queries/tasks";
import { TASKS_PAGE_LIMIT } from "@/lib/tasks/tasks-page-limit";
import {
  hasTaskListScope,
  type TaskListScope,
} from "@/lib/tasks/task-list-scope";
import type { TaskPendencyFilter } from "@/lib/tasks/task-pendency";
import type { TasksListPresentation } from "@/lib/tasks/tasks-list-present";

type Props = {
  tasks: CrossFrenteTaskRow[];
  filter: TaskListFilter;
  counts: { open: number; done: number; all: number };
  persons: InternalPersonItem[];
  selectedAssignee: string;
  myPersonId: string | null;
  scope: TaskListScope;
  scopeOptions: TaskScopeFilterOptions;
  activePendency: TaskPendencyFilter[];
  listTotal: number;
  currentQuery?: string;
  presentation: TasksListPresentation;
  assigneeOptions: TaskAssigneeOption[];
  today: string;
  expandWaitingClient?: boolean;
  expandAdvancedFilters?: boolean;
};

function emptyMessage(
  filter: TaskListFilter,
  scopedToAssignee: boolean,
  scopedToEntity: boolean,
): string {
  const suffix = scopedToAssignee
    ? " para este responsável"
    : scopedToEntity
      ? " com estes filtros"
      : "";

  if (filter === "open") {
    return scopedToAssignee || scopedToEntity
      ? `Nenhuma tarefa aberta${suffix}. Respira.`
      : "Nenhuma tarefa aberta. Respira.";
  }
  if (filter === "done") {
    return scopedToAssignee || scopedToEntity
      ? `Nenhuma tarefa concluída${suffix} ainda.`
      : "Nenhuma tarefa concluída ainda.";
  }
  return scopedToAssignee || scopedToEntity
    ? `Nenhuma tarefa${suffix}.`
    : "Nenhuma tarefa por aqui.";
}

export function TasksList({
  tasks,
  filter,
  counts,
  persons,
  selectedAssignee,
  myPersonId,
  scope,
  scopeOptions,
  activePendency,
  listTotal,
  currentQuery = "",
  presentation,
  assigneeOptions,
  today,
  expandWaitingClient = false,
  expandAdvancedFilters = false,
}: Props) {
  const { open: inlineOpen, setOpen: setInlineOpen } = useTasksListInlineCreate();
  const showAssignee = selectedAssignee === "all";
  const scopedToEntity = hasTaskListScope(scope);
  const total = listTotal;
  const truncated = total > tasks.length;

  const inlineCtx: InlineCreateContext = {
    scope,
    scopeOptions,
    assigneeOptions,
    currentQuery,
  };

  return (
    <section>
      <TasksToolbar
        filter={filter}
        counts={counts}
        persons={persons}
        selectedAssignee={selectedAssignee}
        myPersonId={myPersonId}
        scope={scope}
        scopeOptions={scopeOptions}
        activePendency={activePendency}
        initialAdvancedOpen={expandAdvancedFilters}
      />

      {tasks.length === 0 && !inlineOpen ? (
        <div className="bg-card border border-line rounded p-7 text-center">
          <p className="font-body text-sm text-mute">
            {emptyMessage(
              filter,
              selectedAssignee !== "all",
              scopedToEntity,
            )}
          </p>
        </div>
      ) : (
        <div className="bg-card border border-line rounded shadow-sm overflow-hidden">
          <ul>
            <TasksListGrouped
              filter={filter}
              executionTasks={presentation.executionTasks}
              executionSections={presentation.executionSections}
              waitingClientTasks={presentation.waitingClientTasks}
              expandWaitingClient={expandWaitingClient}
              subtaskTotals={presentation.subtaskTotals}
              stalledLabelByTaskId={presentation.stalledLabelByTaskId}
              showAssignee={showAssignee}
              currentQuery={currentQuery}
              today={today}
              inlineCreateSlot={
                <TaskListInlineCreate
                  open={inlineOpen}
                  onOpenChange={setInlineOpen}
                  defaultAssigneePersonId={myPersonId}
                  {...inlineCtx}
                />
              }
            />
            {truncated && (
              <li className="text-xs text-mute font-mono px-4 py-2">
                Mostrando {TASKS_PAGE_LIMIT} de {total}. Refine por escopo,
                responsável ou aba pra ver o resto.
              </li>
            )}
          </ul>
        </div>
      )}
    </section>
  );
}
