export type OperationCostCommissionMode = "percent" | "fixed_monthly" | null;

export type OperationCostCommissionShape = {
  category: string;
  commissionPercent: number | null;
  amount: number | null;
  commissionMode: OperationCostCommissionMode;
};

export function isAutoPercentCommissionCost(
  cost: OperationCostCommissionShape,
): boolean {
  if (cost.category !== "comissoes") return false;
  if (cost.commissionMode === "fixed_monthly") return false;
  if (cost.commissionMode === "percent") return true;
  return (
    cost.commissionPercent !== null &&
    cost.commissionPercent !== undefined &&
    cost.commissionPercent > 0
  );
}

export function isAutoFixedMonthlyCommissionCost(
  cost: OperationCostCommissionShape,
): boolean {
  if (cost.category !== "comissoes") return false;
  if (cost.commissionMode === "percent") return false;
  if (cost.commissionMode === "fixed_monthly") {
    return cost.amount !== null && cost.amount > 0;
  }
  return false;
}

/** Legado em R$ sem modo explícito: não gera repasse automático. */
export function isLegacyManualCommissionAmountCost(
  cost: OperationCostCommissionShape,
): boolean {
  return (
    cost.category === "comissoes" &&
    cost.commissionMode === null &&
    cost.commissionPercent === null &&
    cost.amount !== null
  );
}