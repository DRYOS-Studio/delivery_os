import type { ClientChargeRow } from "@/lib/db/queries/client-charges";

export type ClientChargesDisplayGroups = {
  open: ClientChargeRow[];
  paid: ClientChargeRow[];
  canceled: ClientChargeRow[];
  other: ClientChargeRow[];
};

/** Cobrança ainda em aberto na UI (não paga nem cancelada). */
export function isClientChargeOpen(
  charge: Pick<ClientChargeRow, "effectiveStatus">,
): boolean {
  return (
    charge.effectiveStatus !== "paga" && charge.effectiveStatus !== "cancelada"
  );
}

export function compareCalendarYmdAsc(a: string, b: string): number {
  return a.localeCompare(b);
}

export function compareCalendarYmdDesc(a: string, b: string): number {
  return b.localeCompare(a);
}

/** Mês/ano calendário (AAAA-MM) sem conversão de fuso. */
export function calendarYearMonth(ymd: string): string {
  return ymd.slice(0, 7);
}

export function competenceDiffersFromDueMonth(
  competence: string,
  dueDate: string,
): boolean {
  return calendarYearMonth(competence) !== calendarYearMonth(dueDate);
}

/** Exibe desconto explícito ou divergência entre bruto e líquido. */
export function chargeShowsDiscountBreakdown(
  charge: Pick<ClientChargeRow, "amount" | "netDue" | "discountAmount">,
): boolean {
  return charge.discountAmount > 0 || charge.amount !== charge.netDue;
}

export function paidSortKey(charge: ClientChargeRow): string {
  return charge.paidAt ?? charge.dueDate;
}

/** Particiona e ordena cobranças só para apresentação (não altera a query). */
export function groupClientChargesForDisplay(
  charges: ClientChargeRow[],
): ClientChargesDisplayGroups {
  const open: ClientChargeRow[] = [];
  const paid: ClientChargeRow[] = [];
  const canceled: ClientChargeRow[] = [];
  const other: ClientChargeRow[] = [];

  for (const c of charges) {
    if (isClientChargeOpen(c)) {
      open.push(c);
    } else if (c.effectiveStatus === "paga") {
      paid.push(c);
    } else if (c.effectiveStatus === "cancelada") {
      canceled.push(c);
    } else {
      other.push(c);
    }
  }

  open.sort((a, b) => compareCalendarYmdAsc(a.dueDate, b.dueDate));
  paid.sort((a, b) =>
    compareCalendarYmdDesc(paidSortKey(a), paidSortKey(b)),
  );
  canceled.sort((a, b) => compareCalendarYmdDesc(a.dueDate, b.dueDate));
  other.sort((a, b) => compareCalendarYmdDesc(a.dueDate, b.dueDate));

  return { open, paid, canceled, other };
}