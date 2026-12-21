/**
 * Selo de prazo da tarefa (Kanban). Puro e com `today` injetável: a data de
 * vencimento é DATE sem fuso (AAAA-MM-DD), então a conta é feita em dias de
 * calendário, nunca com `new Date("AAAA-MM-DD")` (que vira UTC e erra o dia).
 */
import { isCalendarDate } from "@/lib/utils/calendar-date";
import type { TaskStatus } from "@/lib/db/queries/tasks";
import {
  defaultTaskStatusCatalog,
  isDoneStatus,
  type TaskStatusCatalogEntry,
} from "@/lib/tasks/task-status-catalog";

/** `critical`/`warning`/`neutral` mapeiam 1:1 para variantes da Pill. */
export type DueBadgeTone = "critical" | "warning" | "neutral" | "muted";

export type DueBadge = {
  tone: DueBadgeTone;
  label: string;
  /** dd/mm do prazo; null quando não há prazo. */
  dateLabel: string | null;
  /** Dias de hoje até o prazo (negativo = atrasada); null sem prazo. */
  daysUntil: number | null;
};

function dayNumber(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

/** Dias de calendário de `from` até `to` (AAAA-MM-DD). */
export function calendarDaysBetween(from: string, to: string): number {
  return Math.round(dayNumber(to) - dayNumber(from));
}

/** AAAA-MM-DD de `now` no fuso informado (ex.: hoje em São Paulo no servidor UTC). */
export function calendarDateInTimeZone(now: Date, timeZone: string): string {
  // en-CA formata como AAAA-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export const TASKS_TIME_ZONE = "America/Sao_Paulo";

function shortDate(ymd: string): string {
  const [, m, d] = ymd.split("-");
  return `${d}/${m}`;
}

const NO_DUE: DueBadge = {
  tone: "muted",
  label: "Sem prazo",
  dateLabel: null,
  daysUntil: null,
};

export function dueBadge(
  dueDate: string | null,
  status: TaskStatus,
  today: string,
  catalog: readonly TaskStatusCatalogEntry[] = defaultTaskStatusCatalog(),
): DueBadge {
  if (!dueDate || !isCalendarDate(dueDate) || !isCalendarDate(today)) {
    return NO_DUE;
  }
  const daysUntil = calendarDaysBetween(today, dueDate);
  const dateLabel = shortDate(dueDate);

  // Concluída: mostra o prazo, sem alarmar.
  if (isDoneStatus(status, catalog)) {
    return { tone: "neutral", label: "Prazo", dateLabel, daysUntil };
  }
  if (daysUntil < 0) {
    const n = Math.abs(daysUntil);
    return {
      tone: "critical",
      label: `Atrasada há ${n} ${n === 1 ? "dia" : "dias"}`,
      dateLabel,
      daysUntil,
    };
  }
  if (daysUntil === 0) {
    return { tone: "warning", label: "Vence hoje", dateLabel, daysUntil };
  }
  if (daysUntil === 1) {
    return { tone: "warning", label: "Vence amanhã", dateLabel, daysUntil };
  }
  return {
    tone: "neutral",
    label: `Vence em ${daysUntil} dias`,
    dateLabel,
    daysUntil,
  };
}

/**
 * Ordem dentro da coluna: prazo mais próximo (ou mais atrasado) primeiro,
 * sem prazo por último; desempate por `createdAt` mais recente (mesma regra
 * da lista, que ordena `created_at desc`).
 */
export function compareByDueUrgency(
  a: { dueDate: string | null; createdAt: string },
  b: { dueDate: string | null; createdAt: string },
): number {
  const ad = a.dueDate && isCalendarDate(a.dueDate) ? a.dueDate : null;
  const bd = b.dueDate && isCalendarDate(b.dueDate) ? b.dueDate : null;
  if (ad !== bd) {
    if (ad === null) return 1;
    if (bd === null) return -1;
    return ad < bd ? -1 : 1;
  }
  if (a.createdAt === b.createdAt) return 0;
  return a.createdAt > b.createdAt ? -1 : 1;
}
