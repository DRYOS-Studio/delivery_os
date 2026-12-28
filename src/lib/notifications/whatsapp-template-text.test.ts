import { describe, expect, it } from "vitest";
import {
  buildOverdueTasksSummaryList,
  formatOverdueSummaryListItem,
  overdueBatchTemplateChoice,
  sanitizeWhatsAppTemplateParam,
} from "./whatsapp-template-text";

describe("sanitizeWhatsAppTemplateParam", () => {
  it("removes newlines and tabs", () => {
    expect(sanitizeWhatsAppTemplateParam("a\nb\tc")).toBe("a b c");
  });

  it("collapses 4+ spaces", () => {
    expect(sanitizeWhatsAppTemplateParam("a    b")).toBe("a b");
  });
});

describe("overdueBatchTemplateChoice", () => {
  it("picks template by overdue count", () => {
    expect(overdueBatchTemplateChoice(0)).toBeNull();
    expect(overdueBatchTemplateChoice(1)).toBe("deliveryos_cobranca_tarefa");
    expect(overdueBatchTemplateChoice(2)).toBe(
      "deliveryos_resumo_tarefas_atrasadas",
    );
  });
});

describe("buildOverdueTasksSummaryList", () => {
  it("joins items with pipe separator", () => {
    const { line, includedCount, omittedCount } = buildOverdueTasksSummaryList([
      {
        clientOrOperationLabel: "Client A",
        title: "Task one",
        dueDateLabel: "21/12/2026",
      },
      {
        clientOrOperationLabel: "Client B",
        title: "Task two",
        dueDateLabel: "22/12/2026",
      },
    ]);
    expect(includedCount).toBe(2);
    expect(omittedCount).toBe(0);
    expect(line).toBe(
      "Client A: Task one (21/12/2026) | Client B: Task two (22/12/2026)",
    );
    expect(line).not.toMatch(/[\n\t]/);
  });

  it("truncates with e mais N when too long", () => {
    const items = Array.from({ length: 20 }, (_, i) => ({
      clientOrOperationLabel: `Cliente ${i}`,
      title: `Tarefa longa número ${i} com texto extra`,
      dueDateLabel: "01/01/2026",
    }));
    const { line, omittedCount } = buildOverdueTasksSummaryList(items, 120);
    expect(omittedCount).toBeGreaterThan(0);
    expect(line).toMatch(/e mais \d+\.\.\./);
    expect(sanitizeWhatsAppTemplateParam(line)).toBe(line);
  });

  it("sanitizes item internals", () => {
    const raw = formatOverdueSummaryListItem({
      clientOrOperationLabel: "Cli\nent",
      title: "Ta\tsk",
      dueDateLabel: "21/12/2026",
    });
    expect(raw).not.toMatch(/[\n\t]/);
  });
});