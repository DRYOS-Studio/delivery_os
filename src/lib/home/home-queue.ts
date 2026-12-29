import type { CrossFrenteTaskRow } from "@/lib/db/queries/tasks";
import {
  calendarDaysBetween,
  compareByDueUrgency,
} from "@/lib/tasks/due-badge";
import { isCalendarDate } from "@/lib/utils/calendar-date";

export const HOME_QUEUE_SECTION_LIMIT = 7;
export const HOME_WAITING_CLIENT_LIMIT = 5;

export type HomeQueueSections = {
  overdue: CrossFrenteTaskRow[];
  today: CrossFrenteTaskRow[];
  inProgress: CrossFrenteTaskRow[];
};

export type HomeQueueCounts = {
  overdue: number;
  today: number;
  waitingClient: number;
};

function sortByDue(tasks: CrossFrenteTaskRow[]): CrossFrenteTaskRow[] {
  return tasks.slice().sort((a, b) =>
    compareByDueUrgency(
      { dueDate: a.dueDate, createdAt: a.createdAt },
      { dueDate: b.dueDate, createdAt: b.createdAt },
    ),
  );
}

/**
 * Particiona a faixa de execução (sem `waiting_client`) em atrasadas, hoje e
 * em andamento/bloqueadas, ordenadas por urgência de prazo.
 */
export function splitHomeExecutionQueue(
  executionTasks: CrossFrenteTaskRow[],
  todayYmd: string,
  limitPerSection: number = HOME_QUEUE_SECTION_LIMIT,
): HomeQueueSections {
  const overdue: CrossFrenteTaskRow[] = [];
  const today: CrossFrenteTaskRow[] = [];
  const inProgress: CrossFrenteTaskRow[] = [];

  for (const t of executionTasks) {
    const due = t.dueDate && isCalendarDate(t.dueDate) ? t.dueDate : null;
    if (!due || !isCalendarDate(todayYmd)) {
      inProgress.push(t);
      continue;
    }
    const daysUntil = calendarDaysBetween(todayYmd, due);
    if (daysUntil < 0) overdue.push(t);
    else if (daysUntil === 0) today.push(t);
    else inProgress.push(t);
  }

  return {
    overdue: sortByDue(overdue).slice(0, limitPerSection),
    today: sortByDue(today).slice(0, limitPerSection),
    inProgress: sortByDue(inProgress).slice(0, limitPerSection),
  };
}

export function countHomeQueueTotals(
  executionTasks: CrossFrenteTaskRow[],
  waitingClientTasks: CrossFrenteTaskRow[],
  todayYmd: string,
): HomeQueueCounts {
  let overdue = 0;
  let today = 0;
  for (const t of executionTasks) {
    const due = t.dueDate && isCalendarDate(t.dueDate) ? t.dueDate : null;
    if (!due || !isCalendarDate(todayYmd)) continue;
    const daysUntil = calendarDaysBetween(todayYmd, due);
    if (daysUntil < 0) overdue += 1;
    else if (daysUntil === 0) today += 1;
  }
  return {
    overdue,
    today,
    waitingClient: waitingClientTasks.length,
  };
}

export function homeActionSubtitle(
  counts: HomeQueueCounts,
  greeting: string,
): string {
  const a = counts.overdue;
  const h = counts.today;
  const w = counts.waitingClient;
  const aLabel = a === 1 ? "atrasada" : "atrasadas";
  const hLabel = h === 1 ? "para hoje" : "para hoje";
  return `${greeting} ${a} ${aLabel} · ${h} ${hLabel} · ${w} aguardando cliente`;
}