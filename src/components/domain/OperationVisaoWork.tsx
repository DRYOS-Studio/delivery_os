import Link from "next/link";
import { DesignWorkbench } from "@/components/domain/design-workbench/DesignWorkbench";
import { OperationFrenteShortcuts } from "@/components/domain/OperationFrenteShortcuts";
import { OperationWorkList } from "@/components/domain/OperationWorkList";
import { TaskGeneralPanel } from "@/components/domain/TaskGeneralPanel";
import { getProfile } from "@/lib/auth/server";
import type { FrenteListItem } from "@/lib/db/queries/operations";
import { countTasks, getTask, listTasks } from "@/lib/db/queries/tasks";
import {
  TASKS_TIME_ZONE,
  calendarDateInTimeZone,
} from "@/lib/tasks/due-badge";
import { isOperationDeliveryTaskForPanel } from "@/lib/tasks/operation-delivery-task-panel";
import { loadTaskGeneralPanelForRow } from "@/lib/tasks/load-task-panel";
import { buildTasksListPresentation } from "@/lib/tasks/tasks-list-present";
import {
  operationTaskPanelCloseHref,
  operationVisaoPanelQuery,
} from "@/lib/tasks/tasks-view";

type Props = {
  operationId: string;
  clientId: string;
  frentes: FrenteListItem[];
  tab: string;
  panelTaskId: string | null;
};

export async function OperationVisaoWork({
  operationId,
  clientId,
  frentes,
  tab,
  panelTaskId,
}: Props): Promise<React.JSX.Element> {
  const scope = { operationId };
  const listOptions = { deliveryOnly: true } as const;
  const today = calendarDateInTimeZone(new Date(), TASKS_TIME_ZONE);
  const panelQuery = operationVisaoPanelQuery(tab);

  const [profile, tasks, counts, panelTask] = await Promise.all([
    getProfile(),
    listTasks("open", undefined, scope, [], listOptions),
    countTasks(undefined, scope, listOptions),
    panelTaskId ? getTask(panelTaskId) : Promise.resolve(null),
  ]);

  const listTotal = counts.open;
  const presentation = await buildTasksListPresentation(tasks, "open", today);

  const panelEligible =
    panelTask !== null &&
    isOperationDeliveryTaskForPanel(panelTask, operationId);

  const designPanel =
    panelEligible &&
    panelTask.taskKind === "design" &&
    panelTask.design
      ? panelTask
      : null;
  const generalPanel =
    panelEligible && panelTask.taskKind !== "design"
      ? await loadTaskGeneralPanelForRow(panelTask)
      : null;
  const closeHref = operationTaskPanelCloseHref(operationId, panelQuery);
  const isAdmin = profile?.role === "admin";

  return (
    <>
      <OperationWorkList
        operationId={operationId}
        clientId={clientId}
        panelQuery={panelQuery}
        tasks={tasks}
        listTotal={listTotal}
        presentation={presentation}
        today={today}
      />
      <OperationFrenteShortcuts frentes={frentes} operationId={operationId} />

      {panelTaskId && panelEligible && profile?.user?.id ? (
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
                isAdmin={isAdmin}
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
                isAdmin={isAdmin}
                closeHref={closeHref}
              />
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-mute">
                  Tarefa não encontrada ou sem acesso.
                </p>
                <Link
                  href={closeHref}
                  scroll={false}
                  className="text-xs text-oak underline"
                >
                  Fechar
                </Link>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}