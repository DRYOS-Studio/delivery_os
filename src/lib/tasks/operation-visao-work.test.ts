import { describe, expect, it } from "vitest";
import { operationVisaoPanelQuery } from "@/lib/tasks/tasks-view";

describe("OperationVisaoWork — URLs do painel", () => {
  it("query padrão da aba visão não inclui task", () => {
    expect(operationVisaoPanelQuery("visao")).toBe("tab=visao");
  });
});