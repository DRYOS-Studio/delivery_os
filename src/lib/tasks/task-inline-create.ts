export function inlineCreateTitleError(title: string): string | null {
  return title.trim().length > 0 ? null : "Título obrigatório.";
}