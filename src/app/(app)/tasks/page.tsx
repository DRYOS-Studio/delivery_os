import { Plus } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { TasksKanban } from "@/components/domain/TasksKanban";
import { TasksList } from "@/components/domain/TasksList";
import { TasksToolbar } from "@/components/domain/TasksToolbar";
import { TasksViewSwitcher } from "@/components/domain/TasksViewSwitcher";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { requireProfile } from "@/lib/auth/server";
import { listInternalPersons } from "@/lib/db/queries/persons";
import { listTaskScopeFilterOptions } from "@/lib/db/queries/task-scope-filters";
import {
  TASKS_PAGE_LIMIT,
  countTasks,
  listKanbanTasks,
  listTasks,
  type TaskListFilter,
} from "@/lib/db/queries/tasks";
import {
  TASKS_TIME_ZONE,
  calendarDateInTimeZone,
} from "@/lib/tasks/due-badge";
import {
  parseTaskListScopeParams,
  resolveTaskListScope,
} from "@/lib/tasks/task-list-scope";
import { resolveTasksPageAssignee } from "@/lib/tasks/tasks-page-assignee";
import {
  TASKS_VIEW_COOKIE,
  kanbanDoneSinceIso,
  resolveTasksView,
} from "@/lib/tasks/tasks-view";

type SearchParams = Promise<{
  filter?: string;
  assignee?: string;
  client_id?: string;
  operation_id?: string;
  frente_id?: string;
  view?: string;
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

  const scopeOptions = await listTaskScopeFilterOptions();
  const scope = resolveTaskListScope(
    parseTaskListScopeParams(raw),
    scopeOptions,
  );

  const cookieStore = await cookies();
  const view = resolveTasksView(
    raw.view,
    cookieStore.get(TASKS_VIEW_COOKIE)?.value,
  );
  // "Hoje" em São Paulo, no servidor: o Vercel roda em UTC e o cliente
  // hidrata com o mesmo valor (prop), sem divergência SSR/cliente.
  const today = calendarDateInTimeZone(new Date(), TASKS_TIME_ZONE);

  const [tasks, kanban, counts, persons] = await Promise.all([
    view === "lista" ? listTasks(filter, effectiveAssignee, scope) : [],
    view === "kanban"
      ? listKanbanTasks(effectiveAssignee, scope, kanbanDoneSinceIso(today))
      : null,
    countTasks(effectiveAssignee, scope),
    listInternalPersons(),
  ]);

  const subtitle = `${counts.open} ${counts.open === 1 ? "tarefa aberta" : "tarefas abertas"}`;

  return (
    <>
      <PageHeader
        title="Tasks"
        subtitle={subtitle}
        actions={
          <Link href="/tasks/new">
            <Button variant="sage">
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              Criar tarefa
            </Button>
          </Link>
        }
      />
      <TasksViewSwitcher current={view} />
      {view === "lista" ? (
        <TasksList
          tasks={tasks}
          filter={filter}
          counts={counts}
          persons={persons}
          selectedAssignee={selectedAssignee}
          myPersonId={profile.personId}
          scope={scope}
          scopeOptions={scopeOptions}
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
            scope={scope}
            scopeOptions={scopeOptions}
            showStatusTabs={false}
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
      {view === "calendario" ? (
        <div className="bg-card border border-line rounded p-7 text-center">
          <p className="font-display text-lg text-ink">Calendário</p>
          <p className="font-body text-sm text-mute mt-1">
            Em breve. Enquanto isso, use a Lista ou o Kanban.
          </p>
        </div>
      ) : null}
    </>
  );
}