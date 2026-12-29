import { Plus } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { TasksKanban } from "@/components/domain/TasksKanban";
import { TasksList } from "@/components/domain/TasksList";
import { TasksListHeaderActions } from "@/components/domain/TasksListHeaderActions";
import { TasksListInlineCreateProvider } from "@/components/domain/TasksListInlineCreateContext";
import { TasksToolbar } from "@/components/domain/TasksToolbar";
import { TasksViewSwitcher } from "@/components/domain/TasksViewSwitcher";
import { DesignWorkbench } from "@/components/domain/design-workbench/DesignWorkbench";
import { TaskGeneralPanel } from "@/components/domain/TaskGeneralPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { requireProfile } from "@/lib/auth/server";
import {
  listInternalPersons,
  listTaskAssigneeOptions,
} from "@/lib/db/queries/persons";
import { listTaskScopeFilterOptions } from "@/lib/db/queries/task-scope-filters";
import {
  TASKS_PAGE_LIMIT,
  countListTasks,
  countTasks,
  getTask,
  listKanbanTasks,
  listTasks,
  type TaskListFilter,
} from "@/lib/db/queries/tasks";
import { parseTaskPendencyParams } from "@/lib/tasks/task-pendency";
import { buildTasksListPresentation } from "@/lib/tasks/tasks-list-present";
import {
  TASKS_TIME_ZONE,
  calendarDateInTimeZone,
} from "@/lib/tasks/due-badge";
import {
  hasTaskListScope,
  parseTaskListScopeParams,
  resolveTaskListScope,
} from "@/lib/tasks/task-list-scope";
import { resolveTasksPageAssignee } from "@/lib/tasks/tasks-page-assignee";
import { loadTaskGeneralPanelForRow } from "@/lib/tasks/load-task-panel";
import {
  TASKS_VIEW_COOKIE,
  kanbanDoneSinceIso,
  parseTaskPanelId,
  resolveTasksView,
  taskPanelCloseHref,
} from "@/lib/tasks/tasks-view";
import { parseTasksUiFlags } from "@/lib/tasks/tasks-ui-params";

type SearchParams = Promise<{
  filter?: string;
  assignee?: string;
  client_id?: string;
  operation_id?: string;
  frente_id?: string;
  view?: string;
  task?: string;
  pendencia?: string | string[];
  waiting?: string;
  filters?: string;
}>;

function parseFilter(raw: string | undefined): TaskListFilter {
  if (raw === "done" || raw === "all") return raw;
  return "open";
}

export default async function Page({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const profile = await requireProfile("/tasks");
  const raw = await searchParams;
  const filter = parseFilter(raw.filter);

  const { effectiveAssignee, selectedAssignee } = resolveTasksPageAssignee(
    raw.assignee,
    profile.personId,
  );

  const parsedScope = parseTaskListScopeParams(raw);
  const scopeParamsInUrl = hasTaskListScope(parsedScope);
  const scopeOptionsPromise = listTaskScopeFilterOptions();

  let scope = parsedScope;
  if (scopeParamsInUrl) {
    const scopeOptionsEarly = await scopeOptionsPromise;
    scope = resolveTaskListScope(parsedScope, scopeOptionsEarly);
  } else {
    scope = {};
  }

  const cookieStore = await cookies();
  const view = resolveTasksView(
    raw.view,
    cookieStore.get(TASKS_VIEW_COOKIE)?.value,
  );
  const today = calendarDateInTimeZone(new Date(), TASKS_TIME_ZONE);
  const pendency = parseTaskPendencyParams(raw.pendencia);
  const uiFlags = parseTasksUiFlags(raw);
  const usesPendencyListTotal = pendency.length > 0;

  const panelId = parseTaskPanelId(raw.task);
  const currentQuery = new URLSearchParams(
    Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === "string"),
  ).toString();
  const inlineAssigneeOperationId = scope.operationId;

  const [
    tasks,
    kanban,
    counts,
    listTotalExtra,
    persons,
    assigneeOptions,
    panelTask,
    scopeOptions,
  ] = await Promise.all([
    view === "lista"
      ? listTasks(filter, effectiveAssignee, scope, pendency)
      : Promise.resolve([]),
    view === "kanban"
      ? listKanbanTasks(
          effectiveAssignee,
          scope,
          kanbanDoneSinceIso(today),
          pendency,
        )
      : Promise.resolve(null),
    countTasks(effectiveAssignee, scope),
    usesPendencyListTotal
      ? countListTasks(filter, effectiveAssignee, scope, pendency)
      : Promise.resolve(null),
    listInternalPersons(),
    view === "lista"
      ? listTaskAssigneeOptions(inlineAssigneeOperationId)
      : Promise.resolve([]),
    panelId ? getTask(panelId) : Promise.resolve(null),
    scopeOptionsPromise,
  ]);

  const listTotal = usesPendencyListTotal
    ? (listTotalExtra ?? 0)
    : counts[filter];

  const resolvedScope = scopeParamsInUrl
    ? resolveTaskListScope(parsedScope, scopeOptions)
    : scope;

  const designPanel =
    panelTask?.taskKind === "design" && panelTask.design ? panelTask : null;
  const generalPanel =
    panelTask && panelTask.taskKind !== "design"
      ? await loadTaskGeneralPanelForRow(panelTask)
      : null;
  const closeHref = taskPanelCloseHref(currentQuery);

  const listPresentation =
    view === "lista"
      ? await buildTasksListPresentation(tasks, filter, today)
      : null;

  const subtitle = `${counts.open} ${counts.open === 1 ? "tarefa aberta" : "tarefas abertas"}`;

  const headerActions =
    view === "lista" ? (
      <TasksListHeaderActions />
    ) : (
      <Link href="/tasks/new">
        <Button variant="sage">
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          Criar tarefa
        </Button>
      </Link>
    );

  const body = (
    <>
      <PageHeader title="Tarefas" subtitle={subtitle} actions={headerActions} />
      <TasksViewSwitcher current={view} />
      {view === "lista" && listPresentation ? (
        <TasksList
          tasks={tasks}
          filter={filter}
          counts={counts}
          persons={persons}
          selectedAssignee={selectedAssignee}
          myPersonId={profile.personId}
          scope={resolvedScope}
          scopeOptions={scopeOptions}
          activePendency={pendency}
          listTotal={listTotal}
          currentQuery={currentQuery}
          presentation={listPresentation}
          assigneeOptions={assigneeOptions}
          today={today}
          expandWaitingClient={uiFlags.expandWaitingClient}
          expandAdvancedFilters={uiFlags.expandAdvancedFilters}
        />
      ) : null}
      {view === "kanban" && kanban ? (
        <section>
          <TasksToolbar
            filter={filter}
            counts={counts}
            persons={persons}
            selectedAssignee={selectedAssignee}
            myPersonId={profile.personId}
            scope={resolvedScope}
            scopeOptions={scopeOptions}
            activePendency={pendency}
            showStatusTabs={false}
            initialAdvancedOpen={uiFlags.expandAdvancedFilters}
          />
          <TasksKanban
            tasks={kanban.tasks}
            today={today}
            limit={TASKS_PAGE_LIMIT}
            openTruncated={kanban.openTruncated}
            doneTruncated={kanban.doneTruncated}
          />
        </section>
      ) : null}
      {panelId ? (
        <div
          className="fixed inset-0 z-40 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Detalhe da tarefa"
        >
          <Link
            href={closeHref}
            scroll={false}
            aria-label="Fechar painel"
            className="absolute inset-0 bg-ink/30"
          />
          <div className="relative h-full w-full max-w-[min(100vw,72rem)] overflow-y-auto bg-bg border-l border-line shadow-lg p-4 md:p-7">
            {designPanel ? (
              <DesignWorkbench
                task={designPanel}
                currentUserId={profile.user.id}
                isAdmin={profile.role === "admin"}
                closeHref={closeHref}
              />
            ) : generalPanel ? (
              <TaskGeneralPanel
                task={generalPanel.task}
                assigneeOptions={generalPanel.assigneeOptions}
                subtasks={generalPanel.subtasks}
                comments={generalPanel.comments}
                commentFiles={generalPanel.commentFiles}
                currentUserId={profile.user.id}
                isAdmin={profile.role === "admin"}
                closeHref={closeHref}
              />
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-mute">
                  Tarefa não encontrada ou sem acesso.
                </p>
                <Link href={closeHref} scroll={false} className="text-xs text-oak underline">
                  Fechar
                </Link>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </>
  );

  return view === "lista" ? (
    <TasksListInlineCreateProvider>{body}</TasksListInlineCreateProvider>
  ) : (
    body
  );
}