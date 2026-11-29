/** Espelha `partner_commission_payment_due_date` no Postgres (mês seguinte ao fato gerador). */
export function partnerCommissionPaymentDueDate(
  paymentDay: number | null | undefined,
  /** Primeiro dia do mês do fato gerador (ex.: paid_at da cobrança truncado). */
  generatingMonth: string | null | undefined,
): string | null {
  if (paymentDay == null || !generatingMonth) return null;
  const parts = generatingMonth.slice(0, 10).split("-").map(Number);
  const gy = parts[0];
  const gm = parts[1];
  if (!gy || !gm) return null;

  const nextY = gm === 12 ? gy + 1 : gy;
  const nextM = gm === 12 ? 1 : gm + 1;
  const lastDay = new Date(Date.UTC(nextY, nextM, 0)).getUTCDate();
  const day = Math.min(paymentDay, lastDay);
  return `${nextY}-${String(nextM).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function firstDayOfMonth(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}