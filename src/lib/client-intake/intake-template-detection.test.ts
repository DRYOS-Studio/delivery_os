import { describe, expect, it } from "vitest";
import {
  canonicalIntakeParentTitle,
  computeIntakeSetupPhase,
  frenteHasTemplateParentTasks,
  resolveAppliedIntakeTemplateId,
  taskTitleMatchesIntakeParent,
  type IntakePipelineTaskRow,
} from "@/lib/client-intake/intake-template-detection";
import {
  pipelineInviteStatusLabel,
  registrationInvitationStatusLabel,
} from "@/lib/client-intake/registration-invitation-status";

const PARENT_TEMPLATE =
  "MODELO — Entrada de cliente sem estrutura (setup do zero)";

const tasks: IntakePipelineTaskRow[] = [
  {
    frente_id: "f1",
    parent_task_id: null,
    title: "Entrada de cliente sem estrutura (setup do zero) — Cliente Fictício",
  },
];

describe("intake template title normalization", () => {
  it("aceita tarefa antiga com sufixo de cliente após travessão", () => {
    expect(taskTitleMatchesIntakeParent(tasks[0]!.title, PARENT_TEMPLATE)).toBe(
      true,
    );
  });

  it("ignora prefixo MODELO no modelo e rejeita substring solta", () => {
    expect(
      taskTitleMatchesIntakeParent(
        "Entrada de cliente sem estrutura",
        PARENT_TEMPLATE,
      ),
    ).toBe(false);
    expect(canonicalIntakeParentTitle(PARENT_TEMPLATE)).toBe(
      "entrada de cliente sem estrutura (setup do zero)",
    );
  });

  it("resolve modelo aplicado na frente", () => {
    expect(
      resolveAppliedIntakeTemplateId(tasks, "f1", [
        {
          id: "tpl-arquivado",
          parentTitles: [PARENT_TEMPLATE],
        },
      ]),
    ).toBe("tpl-arquivado");
    expect(
      frenteHasTemplateParentTasks([PARENT_TEMPLATE], tasks, "f1"),
    ).toBe(true);
  });
});

describe("computeIntakeSetupPhase", () => {
  const defaultId = "11111111-1111-4111-8111-111111111111";
  const detectedId = "22222222-2222-4222-8222-222222222222";

  it("pré-seleciona modelo padrão na UI, não o detectado", () => {
    const result = computeIntakeSetupPhase({
      defaultTemplateId: defaultId,
      detectedTemplateId: detectedId,
      journeyStatus: "em_cadastro",
      intakeHoldReason: null,
    });
    expect(result.templateIdForUi).toBe(defaultId);
    expect(result.modelApplied).toBe(true);
    expect(result.stage).toBe("em_implantacao");
  });

  it("em_implantacao na jornada não marca modelo aplicado sozinho", () => {
    const result = computeIntakeSetupPhase({
      defaultTemplateId: defaultId,
      detectedTemplateId: null,
      journeyStatus: "em_implantacao",
      intakeHoldReason: null,
    });
    expect(result.modelApplied).toBe(false);
    expect(result.stage).toBe("em_implantacao");
    expect(result.templateIdForUi).toBe(defaultId);
  });
});

describe("pipeline invite status labels", () => {
  it("rótulo legível para expirado e demais status", () => {
    expect(registrationInvitationStatusLabel("expirado")).toBe("Expirado");
    expect(registrationInvitationStatusLabel("preenchido")).toBe(
      "Aguardando aprovação",
    );
    expect(
      pipelineInviteStatusLabel("expirado", "Convite enviado", true),
    ).toBe("Expirado");
  });
});