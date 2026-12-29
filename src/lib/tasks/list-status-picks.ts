import type { TaskKind, TaskStatus } from "@/lib/db/queries/tasks";
import {
  activeStatusOptions,
  type TaskStatusCatalogEntry,
} from "@/lib/tasks/task-status-catalog";
import { nextCycleStatus } from "@/lib/tasks/status-cycle";

/**
 * Status alternativos na lista quando o ciclo rápido está desabilitado.
 * Design: vazio (revisão/conclusão só na bancada).
 */
export function listStatusPickOptions(
  currentStatus: TaskStatus,
  catalog: readonly TaskStatusCatalogEntry[],
  taskKind: TaskKind = "general",
): TaskStatusCatalogEntry[] {
  if (taskKind === "design") return [];
  if (nextCycleStatus(currentStatus, catalog, taskKind) !== null) return [];
  return activeStatusOptions(catalog).filter((row) => row.key !== currentStatus);
}