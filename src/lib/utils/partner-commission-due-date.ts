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

/** Mês civil seguinte ao primeiro dia do mês de `generatingMonth`. */
export function firstDayOfNextMonth(generatingMonth: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(generatingMonth)) return null;
  const y = Number(generatingMonth.slice(0, 4));
  const m = Number(generatingMonth.slice(5, 7));
  if (!Number.isFinite(y) || !Number.isFinite(m)) return null;
  const next =
    m === 12
      ? { year: y + 1, month: 1 }
      : { year: y, month: m + 1 };
  return `${next.year}-${String(next.month).padStart(2, "0")}-01`;
}

/**
 * Vencimento com fallback quando o parceiro não tem dia de pagamento:
 * dia 1 do mês seguinte ao fato gerador (não o mesmo mês).
 */
export function partnerCommissionDueDateOrFallback(
  paymentDay: number | null | undefined,
  generatingMonth: string | null | undefined,
): string | null {
  const due = partnerCommissionDueDate(paymentDay, generatingMonth);
  if (due) return due;
  if (!generatingMonth) return null;
  return firstDayOfNextMonth(firstDayOfMonth(generatingMonth));
}