import type { Database } from "@/lib/db/types";
import type { IntakePipelineStage } from "@/lib/client-intake/pipeline-types";

const MODELO_PREFIX = /^modelo\s*[—-]\s*/i;
const CLIENT_SUFFIX_SEP = " — ";

export type IntakePipelineTaskRow = {
  frente_id: string;
  parent_task_id: string | null;
  title: string;
};

/** Chave canônica do título da tarefa-mãe do modelo (sem prefixo MODELO). */
export function canonicalIntakeParentTitle(title: string): string {
  let t = title.trim().toLowerCase();
  t = t.replace(MODELO_PREFIX, "");
  return t.trim();
}

/** Título aplicado na Frente pode repetir o modelo ou acrescentar " — <cliente>". */
export function taskTitleMatchesIntakeParent(
  taskTitle: string,
  templateParentTitle: string,
): boolean {
  const parentKey = canonicalIntakeParentTitle(templateParentTitle);
  if (!parentKey) return false;
  const taskKey = canonicalIntakeParentTitle(taskTitle);
  if (taskKey === parentKey) return true;
  const suffix = parentKey + CLIENT_SUFFIX_SEP;
  return taskKey.startsWith(suffix) && taskKey.length > suffix.length;
}

export function frenteHasTemplateParentTasks(
  parentTitles: string[],
  tasks: IntakePipelineTaskRow[],
  frenteId: string,
): boolean {
  if (!parentTitles.length) return false;
  const roots = tasks.filter(
    (t) => t.frente_id === frenteId && t.parent_task_id === null,
  );
  if (roots.length === 0) return false;
  return roots.some((root) =>
    parentTitles.some((parent) =>
      taskTitleMatchesIntakeParent(root.title, parent),
    ),
  );
}

export function resolveAppliedIntakeTemplateId(
  tasks: IntakePipelineTaskRow[],
  frenteId: string,
  templates: { id: string; parentTitles: string[] }[],
): string | null {
  for (const t of templates) {
    if (frenteHasTemplateParentTasks(t.parentTitles, tasks, frenteId)) {
      return t.id;
    }
  }
  return null;
}

export function computeIntakeSetupPhase(params: {
  defaultTemplateId: string | null;
  detectedTemplateId: string | null;
  journeyStatus: Database["public"]["Enums"]["client_journey_status"];
  intakeHoldReason: string | null;
}): {
  stage: IntakePipelineStage;
  modelApplied: boolean;
  templateIdForUi: string | null;
} {
  const modelApplied = params.detectedTemplateId !== null;
  let stage: IntakePipelineStage;
  if (modelApplied || params.journeyStatus === "em_implantacao") {
    stage = "em_implantacao";
  } else if (params.intakeHoldReason) {
    stage = "aguardando_cronograma";
  } else {
    stage = "setup_pendente";
  }
  return {
    stage,
    modelApplied,
    templateIdForUi: params.defaultTemplateId,
  };
}