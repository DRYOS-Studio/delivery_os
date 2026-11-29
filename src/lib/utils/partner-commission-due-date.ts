/** Vencimento = dia do parceiro no mês seguinte ao mês do fato gerador (data civil, sem TZ). */
export function partnerCommissionDueDate(
  paymentDay: number | null | undefined,
  generatingMonth: string | null | undefined,
): string | null {
  if (
    paymentDay === null ||
    paymentDay === undefined ||
    generatingMonth === null ||
    generatingMonth === undefined ||
    !/^\d{4}-\d{2}-\d{2}$/.test(generatingMonth)
  ) {
    return null;
  }
  const parts = generatingMonth.slice(0, 10).split("-").map(Number);
  const y = parts[0];
  const m = parts[1];
  if (y === undefined || m === undefined) return null;
  const firstOfDue = new Date(Date.UTC(y, m, 1));
  const lastOfDue = new Date(Date.UTC(y, m + 1, 0));
  const lastDay = lastOfDue.getUTCDate();
  const day = Math.min(paymentDay, lastDay);
  const due = new Date(
    Date.UTC(firstOfDue.getUTCFullYear(), firstOfDue.getUTCMonth(), day),
  );
  return due.toISOString().slice(0, 10);
}

export function firstDayOfMonth(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}