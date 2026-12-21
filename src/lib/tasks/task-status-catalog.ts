import type { PillVariant } from "@/components/ui/Pill";

export const TASK_STATUS_SEMANTICS = [
  "open",
  "in_progress",
  "waiting",
  "review",
  "done",
] as const;

export type TaskStatusSemantic = (typeof TASK_STATUS_SEMANTICS)[number];

/** Fallback quando a migration do catálogo ainda não rodou (dev local). */
export function defaultTaskStatusCatalog(): TaskStatusCatalogEntry[] {
  return [
    { key: "todo", label: "A fazer", pillVariant: "neutral", sortOrder: 10, semanticCategory: "open", isSystem: true, isActive: true, archivedAt: null },
    { key: "doing", label: "Em andamento", pillVariant: "oak", sortOrder: 20, semanticCategory: "in_progress", isSystem: true, isActive: true, archivedAt: null },
    { key: "waiting_client", label: "Aguardando cliente", pillVariant: "warning", sortOrder: 30, semanticCategory: "waiting", isSystem: true, isActive: true, archivedAt: null },
    { key: "blocked", label: "Bloqueada", pillVariant: "critical", sortOrder: 40, semanticCategory: "waiting", isSystem: true, isActive: true, archivedAt: null },
    { key: "review", label: "Em revisão", pillVariant: "sage", sortOrder: 50, semanticCategory: "review", isSystem: true, isActive: true, archivedAt: null },
    { key: "done", label: "Concluída", pillVariant: "ok", sortOrder: 60, semanticCategory: "done", isSystem: true, isActive: true, archivedAt: null },
  ];
}

export type TaskStatusCatalogEntry = {
  key: string;
  label: string;
  pillVariant: PillVariant;
  sortOrder: number;
  semanticCategory: TaskStatusSemantic;
  isSystem: boolean;
  isActive: boolean;
  archivedAt: string | null;
};

/** Slug de status (snake_case) — valor de `tasks.status`. */
export type TaskStatus = string;

export function openStatusKeys(catalog: readonly TaskStatusCatalogEntry[]): string[] {
  return catalog
    .filter((row) => row.semanticCategory !== "done")
    .map((row) => row.key);
}

export function doneStatusKeys(catalog: readonly TaskStatusCatalogEntry[]): string[] {
  return catalog
    .filter((row) => row.semanticCategory === "done")
    .map((row) => row.key);
}

export function activeStatusOptions(
  catalog: readonly TaskStatusCatalogEntry[],
): TaskStatusCatalogEntry[] {
  return [...catalog]
    .filter((row) => row.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function kanbanColumnStatuses(
  catalog: readonly TaskStatusCatalogEntry[],
): TaskStatusCatalogEntry[] {
  return activeStatusOptions(catalog);
}

export function isOpenStatus(
  status: string,
  catalog: readonly TaskStatusCatalogEntry[],
): boolean {
  const row = catalog.find((c) => c.key === status);
  if (!row) return status !== "done";
  return row.semanticCategory !== "done";
}

export function isDoneStatus(
  status: string,
  catalog: readonly TaskStatusCatalogEntry[],
): boolean {
  const row = catalog.find((c) => c.key === status);
  if (!row) return status === "done";
  return row.semanticCategory === "done";
}

export function statusLabel(
  status: string,
  catalog: readonly TaskStatusCatalogEntry[],
): string {
  return catalog.find((c) => c.key === status)?.label ?? status;
}

export function statusPillVariant(
  status: string,
  catalog: readonly TaskStatusCatalogEntry[],
): PillVariant {
  return catalog.find((c) => c.key === status)?.pillVariant ?? "neutral";
}

export function isReviewOrDoneStatus(
  status: string,
  catalog: readonly TaskStatusCatalogEntry[],
): boolean {
  const row = catalog.find((c) => c.key === status);
  return row?.semanticCategory === "review" || row?.semanticCategory === "done";
}

export function isDoneColumnKey(
  key: string,
  catalog: readonly TaskStatusCatalogEntry[],
): boolean {
  return catalog.find((c) => c.key === key)?.semanticCategory === "done";
}