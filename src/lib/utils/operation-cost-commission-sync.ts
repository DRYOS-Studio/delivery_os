/** Dispara recálculo RPC só quando campos que afetam repasse automático mudaram. */
export function shouldRecalculatePartnerCommissionPendings(
  before: {
    category: string;
    commission_mode: string | null;
    commission_percent: number | null;
    amount: number | null;
  },
  after: {
    category: string;
    commission_mode: string | null;
    commission_percent: number | null;
    amount: number | null;
  },
): boolean {
  if (after.category !== "comissoes") return false;
  if (before.category !== "comissoes" && after.category === "comissoes") {
    return (
      after.commission_mode === "fixed_monthly" ||
      (after.commission_percent !== null && after.commission_percent > 0)
    );
  }
  return (
    before.commission_mode !== after.commission_mode ||
    before.commission_percent !== after.commission_percent ||
    before.amount !== after.amount
  );
}