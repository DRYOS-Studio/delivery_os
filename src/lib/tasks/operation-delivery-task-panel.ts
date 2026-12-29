import type { TaskRow } from "@/lib/db/queries/tasks";

/** Painel `?task=` na operação: mesma operação e tarefa de entrega (não área). */
export function isOperationDeliveryTaskForPanel(
  task: Pick<TaskRow, "operationId" | "areaId">,
  operationId: string,
): boolean {
  return task.operationId === operationId && task.areaId === null;
}

export function operationOpenTasksListHref(
  operationId: string,
  clientId: string,
): string {
  const params = new URLSearchParams({
    filter: "open",
    assignee: "all",
    operation_id: operationId,
    client_id: clientId,
  });
  return `/tasks?${params.toString()}`;
}