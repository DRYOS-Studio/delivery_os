export type IntakePipelineTaskRow = {
  frente_id: string;
  parent_task_id: string | null;
  title: string;
};

export function frenteHasTemplateParentTasks(
  parentTitlesLower: string[],
  tasks: IntakePipelineTaskRow[],
  frenteId: string,
): boolean {
  if (!parentTitlesLower.length) return false;
  const roots = tasks.filter(
    (t) => t.frente_id === frenteId && t.parent_task_id === null,
  );
  if (roots.length === 0) return false;
  const titles = new Set(roots.map((t) => t.title.trim().toLowerCase()));
  return parentTitlesLower.some((p) => titles.has(p));
}

export function resolveAppliedIntakeTemplateId(
  tasks: IntakePipelineTaskRow[],
  frenteId: string,
  templates: { id: string; parentTitlesLower: string[] }[],
): string | null {
  for (const t of templates) {
    if (frenteHasTemplateParentTasks(t.parentTitlesLower, tasks, frenteId)) {
      return t.id;
    }
  }
  return null;
}