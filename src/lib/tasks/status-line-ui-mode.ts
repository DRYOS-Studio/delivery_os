import type { TaskKind, TaskStatus } from "@/lib/db/queries/tasks";
import { listStatusPickOptions } from "@/lib/tasks/list-status-picks";
import type { TaskStatusCatalogEntry } from "@/lib/tasks/task-status-catalog";
import { nextCycleStatus } from "@/lib/tasks/status-cycle";

/** `true` quando a linha mostra o menu ▼ em vez do ciclo rápido. */
export function statusLineShowsPickMenu(
  displayStatus: TaskStatus,
  catalog: readonly TaskStatusCatalogEntry[],
  taskKind: TaskKind = "general",
): boolean {
  const cycleNext = nextCycleStatus(displayStatus, catalog, taskKind);
  const picks = listStatusPickOptions(displayStatus, catalog, taskKind);
  return cycleNext === null && picks.length > 0;
}