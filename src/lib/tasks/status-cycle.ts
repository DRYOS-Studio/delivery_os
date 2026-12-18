import type { TaskKind, TaskStatus } from "@/lib/db/queries/tasks";
import type { TaskStatusCatalogEntry } from "@/lib/tasks/task-status-catalog";

function findBySemantic(
  catalog: readonly TaskStatusCatalogEntry[],
  semantic: TaskStatusCatalogEntry["semanticCategory"],
): string | null {
  return (
    catalog.find((row) => row.isActive && row.semanticCategory === semantic)?.key ??
    null
  );
}

/**
 * Próximo status do botão rápido da lista. `null` = botão desabilitado.
 * Design: entrar/sair de revisão e concluir só pela bancada (o banco recusa o resto).
 */
export function nextCycleStatus(
  status: TaskStatus,
  catalog: readonly TaskStatusCatalogEntry[],
  kind: TaskKind = "general",
): TaskStatus | null {
  const entry = catalog.find((c) => c.key === status);
  if (!entry) return null;
  if (entry.semanticCategory === "waiting" || entry.semanticCategory === "review") {
    return null;
  }
  if (entry.semanticCategory === "done") {
    return findBySemantic(catalog, "open") ?? "todo";
  }
  if (entry.semanticCategory === "open") {
    return findBySemantic(catalog, "in_progress") ?? "doing";
  }
  if (entry.semanticCategory === "in_progress") {
    if (kind === "design") return null;
    return findBySemantic(catalog, "done") ?? "done";
  }
  return null;
}