import type { CrossFrenteTaskRow } from "@/lib/db/queries/tasks";

/** Ids de tarefas-mãe cuja contagem X/Y precisa ir ao banco (top-level na lista). */
export function parentIdsForSubtaskTotals(
  tasks: Pick<CrossFrenteTaskRow, "id" | "parentTaskId">[],
): string[] {
  const visibleIds = new Set(tasks.map((t) => t.id));
  const ids = tasks
    .filter((t) => !t.parentTaskId || !visibleIds.has(t.parentTaskId))
    .map((t) => t.id);
  return [...new Set(ids)];
}

export type TaskListSections = {
  waitingClient: CrossFrenteTaskRow[];
  execution: CrossFrenteTaskRow[];
};

/** Na aba abertas, `waiting_client` sai da fila principal; demais filtros não separam. */
export function splitWaitingClientBand(
  tasks: CrossFrenteTaskRow[],
  filter: "open" | "done" | "all",
): TaskListSections {
  if (filter !== "open") {
    return { waitingClient: [], execution: tasks };
  }
  const waitingClient: CrossFrenteTaskRow[] = [];
  const execution: CrossFrenteTaskRow[] = [];
  for (const t of tasks) {
    if (t.status === "waiting_client") waitingClient.push(t);
    else execution.push(t);
  }
  return { waitingClient, execution };
}

/** Agrupa o subset em pai → filhas. Filha órfã vira top-level (mesma regra da Frente). */
export function topLevelTasksInList<
  T extends Pick<CrossFrenteTaskRow, "id" | "parentTaskId">,
>(tasks: T[]): T[] {
  const visibleIds = new Set(tasks.map((t) => t.id));
  return tasks.filter(
    (t) => !t.parentTaskId || !visibleIds.has(t.parentTaskId),
  );
}

export function childTasksInList<
  T extends Pick<CrossFrenteTaskRow, "id" | "parentTaskId">,
>(tasks: T[], parentId: string): T[] {
  return tasks.filter((t) => t.parentTaskId === parentId);
}