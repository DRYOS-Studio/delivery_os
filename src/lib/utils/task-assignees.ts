/** Responsáveis de tarefa: helpers puros (reaproveitados por Client Components). */
export type AssigneeKind = "internal" | "external";

export type TaskAssigneeOption = {
  id: string;
  name: string;
  kind: AssigneeKind;
  clientId: string | null;
};

/** Rótulo exibido; externo é marcado, sem nenhum dado de contato. */
export function assigneeDisplayName(person: { name: string; kind: AssigneeKind | null | undefined }): string {
  return person.kind === "external" ? `${person.name} (externo)` : person.name;
}

/** Internos sempre; externos apenas do cliente da operação escolhida. */
export function assigneeOptionsForClient<T extends { kind: AssigneeKind; clientId: string | null }>(
  options: T[],
  clientId: string | null,
): T[] {
  return options.filter((o) => o.kind === "internal" || (clientId !== null && o.clientId === clientId));
}

/**
 * Garante que responsáveis já gravados continuem como opção (ex.: pessoa
 * arquivada); sem isso o MultiSelect os perderia ao salvar a edição.
 */
export function withCurrentAssignees(
  options: TaskAssigneeOption[],
  current: Array<{ id: string; name: string; kind: AssigneeKind }>,
): TaskAssigneeOption[] {
  const ids = new Set(options.map((o) => o.id));
  const missing = current
    .filter((c) => !ids.has(c.id))
    .map((c) => ({ id: c.id, name: assigneeDisplayName(c), kind: c.kind, clientId: null }));
  return [...options, ...missing];
}
