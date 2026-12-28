import { TASKS_TIME_ZONE, calendarDateInTimeZone, calendarDaysBetween } from "@/lib/tasks/due-badge";

/** Valor de status em linhas de `activity_events` (jsonb string). */
export function activityStatusValue(raw: unknown): string | null {
  if (typeof raw === "string") return raw;
  return null;
}

/**
 * `sinceIso` → instante em que entrou em `waiting_client` (evento ou fallback).
 * `todayYmd` em AAAA-MM-DD no fuso de tarefas (São Paulo).
 */
export function stalledDaysSince(
  sinceIso: string,
  todayYmd: string,
  timeZone: string = TASKS_TIME_ZONE,
): number {
  const sinceYmd = calendarDateInTimeZone(new Date(sinceIso), timeZone);
  return Math.max(0, calendarDaysBetween(sinceYmd, todayYmd));
}

export function stalledLabel(days: number): string {
  if (days <= 0) return "Parado hoje";
  if (days === 1) return "Parado há 1 dia";
  return `Parado há ${days} dias`;
}

/**
 * Dado um batch de eventos de status (mais recente primeiro por `created_at`),
 * devolve o instante da última entrada em `waiting_client` por `subject_id`.
 */
export function latestWaitingClientSinceFromEvents(
  events: Array<{ subjectId: string; createdAt: string; newValue: unknown }>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of events) {
    if (out[e.subjectId]) continue;
    if (activityStatusValue(e.newValue) === "waiting_client") {
      out[e.subjectId] = e.createdAt;
    }
  }
  return out;
}

export function mergeWaitingClientSince(
  taskIds: string[],
  fromEvents: Record<string, string>,
  createdAtFallback: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of taskIds) {
    out[id] = fromEvents[id] ?? createdAtFallback[id] ?? new Date(0).toISOString();
  }
  return out;
}

export function sortByStalledDaysDesc<
  T extends { id: string },
>(
  tasks: T[],
  sinceByTaskId: Record<string, string>,
  todayYmd: string,
): T[] {
  return [...tasks].sort((a, b) => {
    const da = stalledDaysSince(sinceByTaskId[a.id] ?? a.id, todayYmd);
    const db = stalledDaysSince(sinceByTaskId[b.id] ?? b.id, todayYmd);
    if (db !== da) return db - da;
    return a.id.localeCompare(b.id);
  });
}