import {
  hasTaskListScope,
  type TaskListScope,
} from "@/lib/tasks/task-list-scope";
import type { TaskPendencyFilter } from "@/lib/tasks/task-pendency";

export function parseTasksUiFlags(search: {
  waiting?: string;
  filters?: string;
}): { expandWaitingClient: boolean; expandAdvancedFilters: boolean } {
  return {
    expandWaitingClient: search.waiting === "open",
    expandAdvancedFilters: search.filters === "open",
  };
}

export function countAdvancedTaskFilters(
  scope: TaskListScope,
  activePendency: TaskPendencyFilter[],
): number {
  let n = 0;
  if (scope.clientId) n += 1;
  if (scope.operationId) n += 1;
  if (scope.frenteId) n += 1;
  n += activePendency.length;
  return n;
}

export function hasAdvancedTaskFilters(
  scope: TaskListScope,
  activePendency: TaskPendencyFilter[],
): boolean {
  return hasTaskListScope(scope) || activePendency.length > 0;
}