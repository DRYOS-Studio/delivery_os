/** Filtros de pendência na fila `/tasks` (`?pendencia=` repetível na URL). */
export const TASK_PENDENCY_VALUES = ["sem_prazo", "sem_responsavel"] as const;
export type TaskPendencyFilter = (typeof TASK_PENDENCY_VALUES)[number];

type AssigneeLink = { person_id: string };

export type PendencyRow = {
  id: string;
  parent_task_id: string | null;
  due_date?: string | null;
  assigneeLinks: AssigneeLink[] | null | undefined;
};

export function parseTaskPendencyParams(
  raw: string | string[] | undefined,
): TaskPendencyFilter[] {
  if (!raw) return [];
  const values = Array.isArray(raw) ? raw : [raw];
  const out: TaskPendencyFilter[] = [];
  for (const v of values) {
    if ((TASK_PENDENCY_VALUES as readonly string[]).includes(v) && !out.includes(v as TaskPendencyFilter)) {
      out.push(v as TaskPendencyFilter);
    }
  }
  return out;
}

function ownAssigneeCount(row: PendencyRow): number {
  return Array.isArray(row.assigneeLinks) ? row.assigneeLinks.length : 0;
}

/** Subtarefa sem responsável próprio cuja mãe tem responsável não conta como sem responsável. */
export function taskIsSemResponsavel(
  row: PendencyRow,
  parentOwnAssigneeCount: Map<string, number>,
): boolean {
  if (ownAssigneeCount(row) > 0) return false;
  if (row.parent_task_id === null) return true;
  return (parentOwnAssigneeCount.get(row.parent_task_id) ?? 0) === 0;
}

export function buildParentAssigneeCountMap(
  rows: PendencyRow[],
  linksByTaskId: Map<string, number>,
): Map<string, number> {
  const parentIds = new Set(
    rows.map((r) => r.parent_task_id).filter((id): id is string => id !== null),
  );
  const map = new Map<string, number>();
  for (const id of parentIds) {
    map.set(id, linksByTaskId.get(id) ?? 0);
  }
  return map;
}

export function rowMatchesPendencyFilters(
  row: PendencyRow,
  pendency: TaskPendencyFilter[],
  parentOwnAssigneeCount: Map<string, number>,
): boolean {
  if (pendency.length === 0) return true;
  for (const p of pendency) {
    if (p === "sem_prazo" && row.due_date != null) return false;
    if (
      p === "sem_responsavel" &&
      !taskIsSemResponsavel(row, parentOwnAssigneeCount)
    ) {
      return false;
    }
  }
  return true;
}