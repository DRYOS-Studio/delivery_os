export function inlineCreateTitleError(title: string): string | null {
  return title.trim().length > 0 ? null : "Título obrigatório.";
}

export function defaultInlineAssigneeIds(
  allowedOptionIds: string[],
  defaultAssigneePersonId: string | null | undefined,
): string[] {
  if (!defaultAssigneePersonId) return [];
  const allowed = new Set(allowedOptionIds);
  return allowed.has(defaultAssigneePersonId) ? [defaultAssigneePersonId] : [];
}

/**
 * Ao mudar o cliente (ex.: escolher outra Operação), preserva responsáveis ainda
 * válidos; se nenhum sobrar, reaplica o padrão do usuário.
 */
export function mergeAssigneesAfterScopeChange(
  previousIds: string[],
  allowedOptionIds: string[],
  defaultAssigneePersonId: string | null | undefined,
): string[] {
  const allowed = new Set(allowedOptionIds);
  const kept = previousIds.filter((id) => allowed.has(id));
  if (kept.length > 0) return kept;
  return defaultInlineAssigneeIds(allowedOptionIds, defaultAssigneePersonId);
}

/** Após salvar inline: próxima tarefa mantém o responsável padrão pré-selecionado. */
export function assigneeIdsAfterInlineSave(
  allowedOptionIds: string[],
  defaultAssigneePersonId: string | null | undefined,
): string[] {
  return defaultInlineAssigneeIds(allowedOptionIds, defaultAssigneePersonId);
}