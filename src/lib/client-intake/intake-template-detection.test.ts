import { describe, expect, it } from "vitest";
import {
  frenteHasTemplateParentTasks,
  resolveAppliedIntakeTemplateId,
  type IntakePipelineTaskRow,
} from "@/lib/client-intake/intake-template-detection";

const tasks: IntakePipelineTaskRow[] = [
  {
    frente_id: "f1",
    parent_task_id: null,
    title: "Onboarding Acme Corp",
  },
  {
    frente_id: "f1",
    parent_task_id: "child",
    title: "Subtarefa avulsa",
  },
  {
    frente_id: "f2",
    parent_task_id: null,
    title: "Outra frente",
  },
];

describe("intake template detection", () => {
  it("reconhece tarefa-mãe do modelo", () => {
    expect(
      frenteHasTemplateParentTasks(
        ["onboarding acme corp"],
        tasks,
        "f1",
      ),
    ).toBe(true);
  });

  it("ignora tarefas avulsas sem pai de modelo", () => {
    expect(
      frenteHasTemplateParentTasks(["tarefa inexistente"], tasks, "f1"),
    ).toBe(false);
  });

  it("resolve o primeiro modelo que bate", () => {
    expect(
      resolveAppliedIntakeTemplateId(tasks, "f1", [
        { id: "tpl-b", parentTitlesLower: ["kickoff"] },
        { id: "tpl-a", parentTitlesLower: ["onboarding acme corp"] },
      ]),
    ).toBe("tpl-a");
  });
});