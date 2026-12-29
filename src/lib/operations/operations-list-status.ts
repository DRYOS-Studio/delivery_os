import type { OperationListItem } from "@/lib/db/queries/operations";
import { ACTIVE_STATUSES } from "@/lib/utils/operation-status";
import type { StatusFilter } from "@/lib/utils/status-filter";

export type OperationStatusChipCounts = {
  todas: number;
  em_construcao: number;
  em_operacao: number;
  janela_critica: number;
};

export function countOperationsForStatusChips(
  operations: OperationListItem[],
): OperationStatusChipCounts {
  return {
    todas: operations.length,
    em_construcao: operations.filter((o) => o.status === "em_construcao").length,
    em_operacao: operations.filter((o) => o.status === "em_operacao").length,
    janela_critica: operations.filter((o) => o.status === "janela_critica")
      .length,
  };
}

export function filterOperationsByStatus(
  operations: OperationListItem[],
  status: StatusFilter,
): OperationListItem[] {
  if (status === "todas") return operations;
  return operations.filter((o) => o.status === status);
}

export function countTerminalNonArchived(
  operations: OperationListItem[],
): number {
  return operations.filter((o) => !ACTIVE_STATUSES.includes(o.status)).length;
}

export function operationsListSubtitle(
  activeCount: number,
  terminalNonArchived: number,
): string {
  if (terminalNonArchived > 0) {
    const a = `${activeCount} ${activeCount === 1 ? "ativa" : "ativas"}`;
    const e = `${terminalNonArchived} ${terminalNonArchived === 1 ? "encerrada" : "encerradas"}`;
    return `${a} · ${e}`;
  }
  return `${activeCount} ${activeCount === 1 ? "Operação ativa" : "Operações ativas"}`;
}