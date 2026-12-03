import type { TaskKind, TaskStatus } from "@/lib/db/queries/tasks";

/**
 * Próximo status do botão rápido da lista. `null` = botão desabilitado.
 * Design: entrar/sair de revisão e concluir só pela bancada (o banco recusa o resto).
 */
export function nextCycleStatus(status: TaskStatus, kind: TaskKind = "general"): TaskStatus | null {
  if (status === "blocked" || status === "review") return null;
  if (status === "todo") return "doing";
  if (status === "done") return "todo";
  return kind === "design" ? null : "done";
}
