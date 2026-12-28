import { describe, expect, it } from "vitest";
import { overdueBatchTemplateChoice } from "./whatsapp-template-text";
import {
  buildClientOperationLabel,
  buildTemplateParamsForTests,
  formatTaskDueDateForTemplate,
  personFirstName,
  taskChargeStatusLabel,
} from "./task-whatsapp";
import { defaultTaskStatusCatalog } from "@/lib/tasks/task-status-catalog";

describe("task whatsapp template formatting", () => {
  it("uses first name fallback", () => {
    expect(personFirstName("Maria Clara Souza")).toBe("Maria");
    expect(personFirstName("  João  ")).toBe("João");
  });

  it("formats due date or Sem prazo", () => {
    expect(formatTaskDueDateForTemplate("2026-03-15")).toBe("15/03/2026");
    expect(formatTaskDueDateForTemplate(null)).toBe("Sem prazo");
  });

  it("builds client / operation label", () => {
    expect(buildClientOperationLabel("Acme", "Core 2026")).toBe(
      "Acme — Core 2026",
    );
    expect(buildClientOperationLabel(null, "Core 2026")).toBe("Core 2026");
  });

  it("builds positional template params", () => {
    const assigned = buildTemplateParamsForTests("deliveryos_tarefa_atribuida", {
      firstName: "Ana",
      clientOperation: "Cliente — Op",
      title: "Revisar briefing",
      dueDate: "2026-01-10",
    });
    expect(assigned).toEqual([
      "Ana",
      "Cliente — Op",
      "Revisar briefing",
      "10/01/2026",
    ]);

    const charge = buildTemplateParamsForTests("deliveryos_cobranca_tarefa", {
      firstName: "Ana",
      clientOperation: "Cliente — Op",
      title: "Revisar briefing",
      dueDate: null,
      statusLabel: "Atrasada",
    });
    expect(charge[4]).toBe("Atrasada");
    expect(charge[3]).toBe("Sem prazo");
  });

  it("marks overdue as Atrasada", async () => {
    const label = await taskChargeStatusLabel(
      "todo",
      "2020-01-01",
      defaultTaskStatusCatalog(),
    );
    expect(label).toBe("Atrasada");
  });

  it("builds resumo template params", () => {
    const params = buildTemplateParamsForTests(
      "deliveryos_resumo_tarefas_atrasadas",
      {
        firstName: "Ana",
        clientOperation: "ignored",
        title: "ignored",
        dueDate: null,
        overdueCount: 3,
        overdueListLine: "C1: T1 (01/01/2026) | C2: T2 (02/01/2026)",
      },
    );
    expect(params).toEqual([
      "Ana",
      "3",
      "C1: T1 (01/01/2026) | C2: T2 (02/01/2026)",
    ]);
  });

  it("delegates batch template choice to shared rule", () => {
    expect(overdueBatchTemplateChoice(1)).toBe("deliveryos_cobranca_tarefa");
    expect(overdueBatchTemplateChoice(3)).toBe(
      "deliveryos_resumo_tarefas_atrasadas",
    );
  });
});