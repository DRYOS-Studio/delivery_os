import {
  isAutoFixedMonthlyCommissionCost,
  isAutoPercentCommissionCost,
} from "@/lib/utils/operation-cost-commission-mode";
import {
  commissionAmountOnClientPayment,
  roundMoney2,
} from "@/lib/utils/commission-on-charge-payment";
import {
  firstDayOfMonth,
  partnerCommissionDueDateOrFallback,
} from "@/lib/utils/partner-commission-due-date";
import { addCalendarDays } from "@/lib/utils/calendar-date";
import type { CashFlowUpcomingEvent } from "@/lib/utils/real-cash-flow";

export type CommissionDisbursementRow = {
  id: string;
  amount: number;
  paid_at: string | null;
  due_date: string | null;
  operation_cost_id: string | null;
  client_charge_id: string;
  charge_paid_at: string | null;
  commission_payment_day: number | null;
};

export type CommissionCostForCharge = {
  id: string;
  operation_id: string;
  commission_percent: number | null;
  amount: number | null;
  commission_mode: "percent" | "fixed_monthly" | null;
  referral_partner_id: string | null;
  label: string;
};

export type PaidChargeForCommission = {
  id: string;
  operation_id: string | null;
  paid_amount: number | null;
  paid_at: string | null;
  status: string;
  charge_type: string;
};

export function resolveCommissionCashFlowDate(
  row: CommissionDisbursementRow,
): string | null {
  if (row.paid_at) return row.paid_at;
  const chargePaidAt = row.charge_paid_at;
  if (!chargePaidAt) {
    return row.due_date;
  }
  const generatingMonth = firstDayOfMonth(chargePaidAt);
  return (
    row.due_date ??
    partnerCommissionDueDateOrFallback(
      row.commission_payment_day,
      generatingMonth,
    ) ??
    chargePaidAt
  );
}

function disbursementOutFromResolved(row: CommissionDisbursementRow): {
  date: string;
  amount: number;
  projected: boolean;
} | null {
  const date = resolveCommissionCashFlowDate(row);
  if (!date) return null;
  return {
    date,
    amount: row.amount,
    projected: !row.paid_at,
  };
}

/** Inclui comissões com `due_date` derivado do recebimento quando a linha no banco está incompleta. */
export function commissionRowsForCashFlow(
  disbursements: CommissionDisbursementRow[],
  paidCharges: PaidChargeForCommission[],
  costs: CommissionCostForCharge[],
  partners: Map<string, number | null>,
): CommissionDisbursementRow[] {
  const byKey = new Map<string, CommissionDisbursementRow>();
  for (const d of disbursements) {
    const key = d.operation_cost_id
      ? `${d.client_charge_id}:${d.operation_cost_id}`
      : `id:${d.id}`;
    byKey.set(key, d);
  }

  const costsByOp = new Map<string, CommissionCostForCharge[]>();
  for (const cost of costs) {
    if (!cost.referral_partner_id) continue;
    const shape = {
      category: "comissoes" as const,
      commissionPercent: cost.commission_percent,
      amount: cost.amount,
      commissionMode: cost.commission_mode ?? null,
    };
    if (
      !isAutoPercentCommissionCost(shape) &&
      !isAutoFixedMonthlyCommissionCost(shape)
    ) {
      continue;
    }
    const list = costsByOp.get(cost.operation_id) ?? [];
    list.push(cost);
    costsByOp.set(cost.operation_id, list);
  }

  for (const ch of paidCharges) {
    if (ch.status === "cancelada" || !ch.operation_id || !ch.paid_at) continue;
    const paidAmount = ch.paid_amount ?? 0;
    if (paidAmount <= 0) continue;
    const opCosts = costsByOp.get(ch.operation_id) ?? [];
    for (const cost of opCosts) {
      const key = `${ch.id}:${cost.id}`;
      if (byKey.has(key)) continue;
      const shape = {
        category: "comissoes" as const,
        commissionPercent: cost.commission_percent,
        amount: cost.amount,
        commissionMode: cost.commission_mode ?? null,
      };
      if (!cost.referral_partner_id) continue;

      let amount = 0;
      if (isAutoFixedMonthlyCommissionCost(shape)) {
        if (ch.charge_type !== "mensalidade" || ch.status !== "paga") continue;
        amount = roundMoney2(cost.amount ?? 0);
      } else if (isAutoPercentCommissionCost(shape)) {
        const pct = cost.commission_percent ?? 0;
        if (pct <= 0) continue;
        amount = roundMoney2(commissionAmountOnClientPayment(paidAmount, pct));
      } else {
        continue;
      }
      if (amount <= 0) continue;
      const generatingMonth = firstDayOfMonth(ch.paid_at);
      const paymentDay =
        partners.get(cost.referral_partner_id) ?? null;
      byKey.set(key, {
        id: `synthetic-${key}`,
        amount,
        paid_at: null,
        due_date:
          partnerCommissionDueDateOrFallback(paymentDay, generatingMonth) ??
          generatingMonth,
        operation_cost_id: cost.id,
        client_charge_id: ch.id,
        charge_paid_at: ch.paid_at,
        commission_payment_day: paymentDay,
      });
    }
  }

  return [...byKey.values()];
}

export function collectCommissionUpcomingEvents(
  rows: CommissionDisbursementRow[],
  asOf: string,
  windowEnd: string,
): CashFlowUpcomingEvent[] {
  const events: CashFlowUpcomingEvent[] = [];
  for (const row of rows) {
    const out = disbursementOutFromResolved(row);
    if (!out) continue;
    if (out.projected === false) {
      if (out.date <= asOf || out.date > windowEnd) continue;
    } else if (out.date <= asOf || out.date > windowEnd) {
      continue;
    }
    events.push({
      date: out.date,
      amount: out.amount,
      direction: "out",
      label: "Comissão prevista",
      kind: "commission",
    });
  }
  return events;
}

export function projectedWindowEnd(asOf: string): string {
  return addCalendarDays(asOf, 30);
}