import type { PartnerPortalLine, PartnerPortalSnapshot } from "@/lib/db/queries/partner-portal";
import {
  calendarDateFromValue,
  calendarDateInTimeZone,
  FINANCE_TIME_ZONE,
  financeCalendarToday,
} from "@/lib/utils/calendar-date";
import { compareCalendarYmdAsc } from "@/lib/utils/client-charges-display";
import { partnerPortalJourneyGroup } from "@/lib/utils/partner-portal-journey";

export type PartnerPortalFlatLine = PartnerPortalLine & {
  clientId: string;
};

export type PartnerPortalNextPayment =
  | { kind: "none" }
  | { kind: "no_pending" }
  | { kind: "scheduled"; date: string; total: number }
  | { kind: "date_undefined"; pendingWithoutDate: number };

export type PartnerPortalMetrics = {
  pendingTotal: number;
  overdueTotal: number;
  nextPayment: PartnerPortalNextPayment;
  paidTotal: number;
  paidCurrentYear: number;
  currentYear: number;
  activeClients: number;
  startingClients: number;
  previousMonthCommission: number;
  previousMonthLabel: string;
  recurringEstimate: number | null;
  showRecurringEstimate: boolean;
};

function flattenLines(snapshot: PartnerPortalSnapshot): PartnerPortalFlatLine[] {
  const out: PartnerPortalFlatLine[] = [];
  for (const ref of snapshot.referrals) {
    for (const line of ref.lines) {
      out.push({ ...line, clientId: ref.clientId });
    }
  }
  return out;
}

function paidYearSaoPaulo(paidAt: string): number | null {
  const cal = calendarDateFromValue(paidAt);
  if (cal) return Number(cal.slice(0, 4));
  const d = new Date(paidAt);
  if (Number.isNaN(d.getTime())) return null;
  return Number(
    calendarDateInTimeZone(d, FINANCE_TIME_ZONE).slice(0, 4),
  );
}

function previousCalendarMonth(ymd: string): string {
  const [ys, ms] = ymd.split("-");
  const y = Number(ys);
  const m = Number(ms);
  const d = new Date(Date.UTC(y, m - 2, 1));
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${yy}-${mm}`;
}

function formatMonthYearBr(periodYm: string): string {
  const [y, m] = periodYm.split("-");
  return `${m}/${y}`;
}

export function computePartnerPortalNextPayment(
  lines: PartnerPortalFlatLine[],
  todayYmd: string,
): Pick<PartnerPortalMetrics, "nextPayment" | "overdueTotal"> {
  let overdueTotal = 0;
  const futureByDate = new Map<string, number>();
  let pendingWithoutDate = 0;

  for (const line of lines) {
    if (line.kind === "ajuste_manual" || line.pendingAmount <= 0) continue;
    const due = line.dueDate;
    if (!due) {
      pendingWithoutDate += line.pendingAmount;
      continue;
    }
    if (compareCalendarYmdAsc(due, todayYmd) < 0) {
      overdueTotal += line.pendingAmount;
      continue;
    }
    futureByDate.set(due, (futureByDate.get(due) ?? 0) + line.pendingAmount);
  }

  if (futureByDate.size === 0) {
    if (pendingWithoutDate > 0) {
      return {
        overdueTotal,
        nextPayment: { kind: "date_undefined", pendingWithoutDate },
      };
    }
    if (overdueTotal > 0) {
      return { overdueTotal, nextPayment: { kind: "none" } };
    }
    return { overdueTotal, nextPayment: { kind: "no_pending" } };
  }

  const dates = [...futureByDate.keys()].sort(compareCalendarYmdAsc);
  const first = dates[0]!;
  return {
    overdueTotal,
    nextPayment: {
      kind: "scheduled",
      date: first,
      total: futureByDate.get(first) ?? 0,
    },
  };
}

export function sumClientPending(
  lines: PartnerPortalLine[],
): number {
  return lines.reduce((s, l) => s + l.pendingAmount, 0);
}

export function computePartnerPortalMetrics(
  snapshot: PartnerPortalSnapshot,
  now: Date = new Date(),
): PartnerPortalMetrics {
  const todayYmd = financeCalendarToday(now);
  const lines = flattenLines(snapshot);
  const pendingTotal = snapshot.totals.pending;
  const { nextPayment, overdueTotal } = computePartnerPortalNextPayment(
    lines,
    todayYmd,
  );

  const paidTotal = snapshot.totals.paid;
  const currentYear = Number(todayYmd.slice(0, 4));
  let paidCurrentYear = 0;
  for (const line of lines) {
    if (line.paidAmount <= 0 || !line.paidAt) continue;
    const y = paidYearSaoPaulo(line.paidAt);
    if (y === currentYear) paidCurrentYear += line.paidAmount;
  }

  let activeClients = 0;
  let startingClients = 0;
  for (const ref of snapshot.referrals) {
    const g = partnerPortalJourneyGroup(ref.journeyStatus);
    if (g === "ativo") activeClients += 1;
    if (g === "em_inicio") startingClients += 1;
  }

  const prevPeriod = previousCalendarMonth(todayYmd);
  let previousMonthCommission = 0;
  for (const line of lines) {
    if (line.kind !== "recebimento_comissao" && line.kind !== "recurso_mensal") {
      continue;
    }
    if (line.period === prevPeriod) {
      previousMonthCommission += line.dueAmount;
    }
  }

  const showRecurringEstimate =
    snapshot.recurringCommissionEstimate !== undefined;
  const recurringEstimate = showRecurringEstimate
    ? snapshot.recurringCommissionEstimate ?? 0
    : null;

  return {
    pendingTotal,
    overdueTotal,
    nextPayment,
    paidTotal,
    paidCurrentYear,
    currentYear,
    activeClients,
    startingClients,
    previousMonthCommission,
    previousMonthLabel: formatMonthYearBr(prevPeriod),
    recurringEstimate,
    showRecurringEstimate,
  };
}