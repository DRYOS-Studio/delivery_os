/**
 * Modo de visualização do `/tasks` (Lista · Kanban · Calendário). Estado na
 * URL (`?view=`); a última escolha fica num cookie para quando a URL não traz
 * `view` — lido no servidor, então o primeiro render já sai no modo certo.
 */
import type { TaskStatus } from "@/lib/db/queries/tasks";
import {
  kanbanColumnStatuses,
  type TaskStatusCatalogEntry,
} from "@/lib/tasks/task-status-catalog";
import { compareByDueUrgency } from "@/lib/tasks/due-badge";

export const TASKS_VIEWS = ["lista", "kanban"] as const;
export type TasksView = (typeof TASKS_VIEWS)[number];

const LEGACY_CALENDAR_VIEW = "calendario";

export const TASKS_VIEW_COOKIE = "dryos_tasks_view";
/** Janela da coluna Concluída no Kanban. */
export const KANBAN_DONE_WINDOW_DAYS = 30;

const BASE_PATH = "/tasks";

export function parseTasksView(raw: string | undefined | null): TasksView | null {
  if (raw === LEGACY_CALENDAR_VIEW) return "lista";
  return (TASKS_VIEWS as readonly string[]).includes(raw ?? "")
    ? (raw as TasksView)
    : null;
}

export function normalizeTasksViewCookie(
  raw: string | undefined,
): string | undefined {
  if (raw === LEGACY_CALENDAR_VIEW) return "lista";
  return raw;
}

/** URL vence; sem URL válida usa a lembrada; senão Lista. */
export function resolveTasksView(
  urlRaw: string | undefined,
  rememberedRaw: string | undefined,
): TasksView {
  return (
    parseTasksView(urlRaw) ??
    parseTasksView(normalizeTasksViewCookie(rememberedRaw)) ??
    "lista"
  );
}

/** Troca só o `view`, preservando todos os outros params. */
export function tasksViewHref(currentQuery: string, view: TasksView): string {
  const params = new URLSearchParams(currentQuery);
  params.set("view", view);
  return `${BASE_PATH}?${params.toString()}`;
}

/** "Ver todas" da coluna Concluída: lista de concluídas, mesmos filtros. */
export function kanbanDoneListHref(currentQuery: string): string {
  const params = new URLSearchParams(currentQuery);
  params.set("view", "lista");
  params.set("filter", "done");
  return `${BASE_PATH}?${params.toString()}`;
}

/**
 * Início (00:00 de São Paulo, UTC-03 fixo desde 2019) do dia `days` antes de
 * `today` — corte de `completed_at` da coluna Concluída.
 */
export function kanbanDoneSinceIso(
  today: string,
  days: number = KANBAN_DONE_WINDOW_DAYS,
): string {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const since = new Date(Date.UTC(y, m - 1, d - days));
  const ymd = since.toISOString().slice(0, 10);
  return `${ymd}T00:00:00-03:00`;
}

/** Mesmo destino do título na Lista: tarefa de área edita pela rota de área. */
export function taskEditHref(task: {
  id: string;
  operationId: string;
  frenteId: string | null;
  areaId: string | null;
}): string {
  return task.areaId
    ? `/operations/${task.operationId}/areas/${task.id}/edit`
    : `/operations/${task.operationId}/frentes/${task.frenteId}/tasks/${task.id}/edit`;
}

const TASK_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Valida o `?task=` do painel; inválido = sem painel. */
export function parseTaskPanelId(raw: string | undefined): string | null {
  return raw && TASK_UUID.test(raw) ? raw : null;
}

/**
 * Design abre a bancada como painel sobre o `/tasks` atual (mesmos filtros e modo);
 * a URL é compartilhável e `/tasks/<id>` é a página direta. Geral segue no fluxo de edição.
 */
export function taskOpenHref(
  task: { id: string; operationId: string; frenteId: string | null; areaId: string | null; taskKind: "general" | "design" },
  currentQuery: string,
): string {
  if (task.taskKind !== "design") return taskEditHref(task);
  const params = new URLSearchParams(currentQuery);
  params.set("task", task.id);
  return `${BASE_PATH}?${params.toString()}`;
}

export function taskPanelCloseHref(currentQuery: string): string {
  const params = new URLSearchParams(currentQuery);
  params.delete("task");
  const q = params.toString();
  return q ? `${BASE_PATH}?${q}` : BASE_PATH;
}

/** Prefixo técnico de `dbErr` (`changeTaskStatusAction: …`) sai da mensagem. */
const TECH_PREFIX = /^[a-z][a-zA-Z0-9_]*: /;

export function kanbanMoveErrorMessage(
  title: string,
  targetLabel: string,
  serverError: string,
): string {
  const reason = serverError.replace(TECH_PREFIX, "").trim().replace(/\.$/, "");
  return `Não foi possível mover “${title}” para ${targetLabel}: ${reason}. A tarefa voltou para a coluna original.`;
}

export function listStatusCycleErrorMessage(
  title: string,
  targetLabel: string,
  serverError: string,
): string {
  const reason = serverError.replace(TECH_PREFIX, "").trim().replace(/\.$/, "");
  return `Não foi possível alterar o status de “${title}” para ${targetLabel}: ${reason}.`;
}

/** Status exibido após tentativa de ciclo rápido na lista. */
export function resolveStatusAfterCycleAttempt(
  previous: TaskStatus,
  attempted: TaskStatus,
  ok: boolean,
): TaskStatus {
  return ok ? attempted : previous;
}

export function buildKanbanColumns(
  catalog: readonly TaskStatusCatalogEntry[],
): ReadonlyArray<{ status: TaskStatus; label: string }> {
  return kanbanColumnStatuses(catalog).map((row) => ({
    status: row.key,
    label: row.label,
  }));
}

export function groupTasksForKanban<
  T extends { status: TaskStatus; dueDate: string | null; createdAt: string },
>(tasks: T[], catalog: readonly TaskStatusCatalogEntry[]): Record<string, T[]> {
  const columns = kanbanColumnStatuses(catalog);
  const groups: Record<string, T[]> = Object.fromEntries(
    columns.map((c) => [c.key, [] as T[]]),
  );
  for (const t of tasks) {
    const bucket = groups[t.status] ?? (groups[t.status] = []);
    bucket.push(t);
  }
  for (const key of Object.keys(groups)) {
    groups[key]?.sort(compareByDueUrgency);
  }
  return groups;
}