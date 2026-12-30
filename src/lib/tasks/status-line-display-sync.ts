import type { TaskStatus } from "@/lib/db/queries/tasks";

/**
 * Sincroniza o status exibido somente com a prop do servidor.
 * Não re-sincronizar ao fim de `pending` evita voltar ao status antigo
 * antes do `router.refresh()` atualizar a prop.
 */
export function displayStatusFromProp(currentStatus: TaskStatus): TaskStatus {
  return currentStatus;
}