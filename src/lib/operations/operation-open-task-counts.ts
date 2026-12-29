import { createServer } from "@/lib/db/client";
import { getTaskStatusCatalog } from "@/lib/db/queries/task-statuses";
import {
  calendarDateInTimeZone,
  calendarDaysBetween,
  TASKS_TIME_ZONE,
} from "@/lib/tasks/due-badge";
import {
  isOpenStatus,
  openStatusKeys,
  type TaskStatusCatalogEntry,
} from "@/lib/tasks/task-status-catalog";
import { calendarDateFromValue, isCalendarDate } from "@/lib/utils/calendar-date";

export type OperationTaskCounts = {
  open: number;
  overdue: number;
  blocked: number;
  waitingClient: number;
};

export type OperationTaskCountRow = {
  operationId: string;
  status: string;
  dueDate: string | null;
};

export type OperationTaskCountsFetchResult =
  | { ok: true; byOperationId: Record<string, OperationTaskCounts> }
  | { ok: false };

const EMPTY_COUNTS: OperationTaskCounts = {
  open: 0,
  overdue: 0,
  blocked: 0,
  waitingClient: 0,
};

const POSTGREST_PAGE_SIZE = 1000;

function emptyCountsMap(
  operationIds: string[],
): Record<string, OperationTaskCounts> {
  const out: Record<string, OperationTaskCounts> = {};
  for (const id of operationIds) {
    out[id] = { ...EMPTY_COUNTS };
  }
  return out;
}

/** Regras alinhadas à lista `/tasks` (aba abertas, sem filtro de responsável). */
export function aggregateOperationTaskCounts(
  rows: readonly OperationTaskCountRow[],
  catalog: readonly TaskStatusCatalogEntry[],
  todayYmd: string,
): Record<string, OperationTaskCounts> {
  const byOp: Record<string, OperationTaskCounts> = {};
  const todayOk = isCalendarDate(todayYmd);

  for (const row of rows) {
    if (!isOpenStatus(row.status, catalog)) continue;
    const acc = (byOp[row.operationId] ??= { ...EMPTY_COUNTS });
    acc.open += 1;
    if (row.status === "blocked") acc.blocked += 1;
    if (row.status === "waiting_client") acc.waitingClient += 1;
    if (todayOk) {
      const due = calendarDateFromValue(row.dueDate);
      if (due && calendarDaysBetween(todayYmd, due) < 0) {
        acc.overdue += 1;
      }
    }
  }
  return byOp;
}

/**
 * Contagens de tarefas abertas por operação, em lote e paginado (sem truncar no
 * limite padrão do PostgREST). Falha retorna `{ ok: false }` — a UI não deve
 * exibir zero como se fosse dado real.
 */
export async function fetchOperationOpenTaskCounts(
  operationIds: string[],
): Promise<OperationTaskCountsFetchResult> {
  if (operationIds.length === 0) {
    return { ok: true, byOperationId: {} };
  }

  try {
    const supabase = await createServer();
    const catalog = await getTaskStatusCatalog();
    const openKeys = openStatusKeys(catalog);
    if (openKeys.length === 0) {
      return { ok: true, byOperationId: emptyCountsMap(operationIds) };
    }

    const today = calendarDateInTimeZone(new Date(), TASKS_TIME_ZONE);
    const collected: OperationTaskCountRow[] = [];
    let offset = 0;

    for (;;) {
      const { data, error } = await supabase
        .from("tasks")
        .select(
          "operation_id, status, due_date, operation:operations!fk_tasks_operation_id!inner(archived_at)",
        )
        .is("operation.archived_at", null)
        .in("operation_id", operationIds)
        .in("status", openKeys)
        .order("id")
        .range(offset, offset + POSTGREST_PAGE_SIZE - 1);

      if (error) return { ok: false };
      const page = data ?? [];
      for (const row of page) {
        collected.push({
          operationId: row.operation_id,
          status: row.status,
          dueDate: row.due_date,
        });
      }
      if (page.length < POSTGREST_PAGE_SIZE) break;
      offset += POSTGREST_PAGE_SIZE;
    }

    const aggregated = aggregateOperationTaskCounts(collected, catalog, today);
    const byOperationId = emptyCountsMap(operationIds);
    for (const [id, counts] of Object.entries(aggregated)) {
      byOperationId[id] = counts;
    }
    return { ok: true, byOperationId };
  } catch {
    return { ok: false };
  }
}