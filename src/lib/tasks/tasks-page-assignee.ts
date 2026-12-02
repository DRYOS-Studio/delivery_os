export type TasksPageAssigneeState = {
  effectiveAssignee: string | undefined;
  selectedAssignee: string;
};

/**
 * Normaliza query `assignee` da página /tasks e o default "minhas tarefas"
 * (sem param na URL quando o responsável é o usuário logado).
 */
export function resolveTasksPageAssignee(
  rawAssignee: string | undefined,
  myPersonId: string | null,
): TasksPageAssigneeState {
  if (rawAssignee === "all") {
    return { effectiveAssignee: undefined, selectedAssignee: "all" };
  }
  if (rawAssignee) {
    return { effectiveAssignee: rawAssignee, selectedAssignee: rawAssignee };
  }
  return {
    effectiveAssignee: myPersonId ?? undefined,
    selectedAssignee: myPersonId ?? "all",
  };
}

/** Rótulo do select de responsável — destaca a opção do usuário logado. */
export function assigneeFilterOptionLabel(
  personName: string,
  personId: string,
  myPersonId: string | null,
): string {
  if (myPersonId && personId === myPersonId) {
    return `${personName} (minhas tarefas)`;
  }
  return personName;
}

/**
 * Membro precisa ver pelo menos a si no dropdown para filtrar tarefas próprias.
 * Admin com lista vazia não é caso de uso; member sem person_id cai em "Todos".
 */
export function memberCanUseAssigneeFilter(
  role: "admin" | "member" | "partner",
  myPersonId: string | null,
  persons: { id: string }[],
): boolean {
  if (role === "admin") return true;
  if (!myPersonId) return persons.length > 0;
  return persons.some((p) => p.id === myPersonId);
}