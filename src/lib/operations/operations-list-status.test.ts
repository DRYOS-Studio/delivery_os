import { describe, expect, it } from "vitest";
import {
  countOperationsForStatusChips,
  countTerminalNonArchived,
  filterOperationsByStatus,
  operationsListSubtitle,
} from "@/lib/operations/operations-list-status";
import type { OperationListItem } from "@/lib/db/queries/operations";

function op(
  partial: Partial<OperationListItem> & Pick<OperationListItem, "id" | "status">,
): OperationListItem {
  return {
    name: "Op",
    clientId: "c1",
    clientName: "Cliente",
    clientSlug: "cliente",
    catalogLineLabel: "Core",
    recurrence: null,
    monthlyRecurringRevenue: null,
    startDate: null,
    endDate: null,
    createdAt: "2026-01-01",
    activeFrentes: 1,
    archivedAt: null,
    ...partial,
  };
}

describe("operations-list-status", () => {
  it("filtra por status e conta chips", () => {
    const list = [
      op({ id: "1", status: "em_construcao" }),
      op({ id: "2", status: "em_operacao" }),
      op({ id: "3", status: "concluida" }),
    ];
    expect(countOperationsForStatusChips(list)).toMatchObject({
      todas: 3,
      em_construcao: 1,
      em_operacao: 1,
      janela_critica: 0,
    });
    expect(filterOperationsByStatus(list, "em_operacao")).toHaveLength(1);
    expect(filterOperationsByStatus(list, "todas")).toHaveLength(3);
  });

  it("subtítulo com encerradas", () => {
    expect(operationsListSubtitle(8, 0)).toBe("8 Operações ativas");
    expect(operationsListSubtitle(8, 2)).toBe("8 ativas · 2 encerradas");
    expect(countTerminalNonArchived([op({ id: "1", status: "cancelada" })])).toBe(
      1,
    );
  });
});