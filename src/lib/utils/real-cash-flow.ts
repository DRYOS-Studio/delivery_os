import { resolveNetReceived } from "@/lib/utils/client-charge-settlement";
import { computeTaxMonthlyAmount } from "@/lib/utils/operation-tax";
import { sumTaxableRevenueByOperationForMonth } from "@/lib/utils/operation-taxable-revenue";
import {
  competenceYmFromDate,
  dasDueDateForPaymentMonth,
} from "@/lib/utils/competence-month";
import type { AccountPayableRow } from "@/lib/db/queries/accounts-payable";

export type CashFlowChargeInput = {
  operation_id: string | null;
  status: string;
  competence: string;
  due_date: string;
  amount: number;
  discount_amount: number;
  paid_at: string | null;
  paid_amount: number | null;
  gateway_fee: number | null;
  net_received: number | null;
  settled_at: string | null;
};

export type CashFlowDisbursementInput = {
  amount: number;
  paid_at: string | null;
  due_date: string | null;
};

export type CashFlowTaxFinancialInput = {
  operation_id: string;
  tax_rate_pct: number | null;
};

export type RealCashFlowInput = {
  initialCashBalance: number;
  initialCashDate: string | null;
  charges: CashFlowChargeInput[];
  disbursements: CashFlowDisbursementInput[];
  accountsPayable: Pick<
    AccountPayableRow,
    | "kind"
    | "status"
    | "competenceMonth"
    | "dueDate"
    | "amount"
    | "paidAt"
    | "paidAmount"
  >[];
  operationFinancials: CashFlowTaxFinancialInput[];
  asOf: string;
};

export type RealCashFlowSummary = {
  cashIn: number;
  cashOut: number;
  projectedOut: number;
  balance: number;
};

function chargeCashIn(ch: CashFlowChargeInput): number | null {
  if (ch.status === "cancelada") return null;
  const paid = ch.paid_amount ?? 0;
  if (paid <= 0) return null;
  return (
    resolveNetReceived(ch.paid_amount, ch.gateway_fee, ch.net_received) ?? paid
  );
}

function chargeCashEventDate(ch: CashFlowChargeInput): string | null {
  if ((ch.paid_amount ?? 0) <= 0) return null;
  return ch.settled_at ?? ch.paid_at ?? ch.due_date;
}

function disbursementOut(d: CashFlowDisbursementInput): {
  date: string;
  amount: number;
  projected: boolean;
} | null {
  if (d.paid_at) {
    return { date: d.paid_at, amount: d.amount, projected: false };
  }
  if (d.due_date) {
    return { date: d.due_date, amount: d.amount, projected: true };
  }
  return null;
}

function payableOut(
  p: Pick<
    AccountPayableRow,
    "status" | "dueDate" | "amount" | "paidAt" | "paidAmount"
  >,
): { date: string; amount: number; projected: boolean } | null {
  if (p.status === "cancelada") return null;
  if (p.status === "paga" && p.paidAt && (p.paidAmount ?? 0) > 0) {
    return {
      date: p.paidAt,
      amount: p.paidAmount ?? p.amount,
      projected: false,
    };
  }
  if (p.status === "prevista") {
    return { date: p.dueDate, amount: p.amount, projected: true };
  }
  return null;
}

export function taxDasCompetencesWithRealGuide(
  payables: Pick<AccountPayableRow, "kind" | "status" | "competenceMonth">[],
): Set<string> {
  const s = new Set<string>();
  for (const p of payables) {
    if (p.kind !== "tax_das" || p.status === "cancelada") continue;
    s.add(competenceYmFromDate(p.competenceMonth));
  }
  return s;
}

function nextCompetenceYm(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  let year = y ?? 2000;
  let month = (m ?? 1) + 1;
  if (month > 12) {
    month = 1;
    year += 1;
  }
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function estimatedDasCashOutflows(
  charges: CashFlowChargeInput[],
  financials: CashFlowTaxFinancialInput[],
  coveredCompetences: Set<string>,
): { competenceYm: string; dueDate: string; amount: number }[] {
  const competenceMonths = new Set<string>();
  for (const ch of charges) {
    if (ch.status === "cancelada") continue;
    competenceMonths.add(competenceYmFromDate(ch.competence));
  }

  const rows: { competenceYm: string; dueDate: string; amount: number }[] = [];
  for (const compYm of competenceMonths) {
    if (coveredCompetences.has(compYm)) continue;
    const fullTaxMap = sumTaxableRevenueByOperationForMonth(
      charges.map((ch) => ({
        operation_id: ch.operation_id,
        status: ch.status,
        competence: ch.competence,
        amount: ch.amount,
        discount_amount: ch.discount_amount,
      })),
      compYm,
    );
    let totalTax = 0;
    for (const fin of financials) {
      const base = fullTaxMap.get(fin.operation_id) ?? 0;
      totalTax += computeTaxMonthlyAmount(base, fin.tax_rate_pct);
    }
    if (totalTax <= 0) continue;
    const paymentYm = nextCompetenceYm(compYm);
    rows.push({
      competenceYm: compYm,
      dueDate: dasDueDateForPaymentMonth(paymentYm),
      amount: Math.round(totalTax * 100) / 100,
    });
  }
  return rows;
}

export function computeRealCashFlowSummary(
  input: RealCashFlowInput,
): RealCashFlowSummary {
  const startDate = input.initialCashDate ?? "1970-01-01";
  let cashIn = 0;
  let cashOut = 0;
  let projectedOut = 0;

  for (const ch of input.charges) {
    const evt = chargeCashEventDate(ch);
    const amount = chargeCashIn(ch);
    if (!evt || amount === null) continue;
    if (evt < startDate || evt > input.asOf) continue;
    cashIn += amount;
  }

  for (const d of input.disbursements) {
    const out = disbursementOut(d);
    if (!out) continue;
    if (out.date < startDate || out.date > input.asOf) continue;
    if (out.projected) projectedOut += out.amount;
    else cashOut += out.amount;
  }

  for (const p of input.accountsPayable) {
    if (p.kind === "tax_das") {
      // DAS real entra só via accounts_payable; estimativa abaixo cobre o restante.
    }
    const out = payableOut(p);
    if (!out) continue;
    if (out.date < startDate || out.date > input.asOf) continue;
    if (out.projected) projectedOut += out.amount;
    else cashOut += out.amount;
  }

  const covered = taxDasCompetencesWithRealGuide(input.accountsPayable);
  const dasEstimates = estimatedDasCashOutflows(
    input.charges,
    input.operationFinancials,
    covered,
  );
  for (const row of dasEstimates) {
    if (row.dueDate < startDate || row.dueDate > input.asOf) continue;
    projectedOut += row.amount;
  }

  const balance = input.initialCashBalance + cashIn - cashOut;

  return {
    cashIn: Math.round(cashIn * 100) / 100,
    cashOut: Math.round(cashOut * 100) / 100,
    projectedOut: Math.round(projectedOut * 100) / 100,
    balance: Math.round(balance * 100) / 100,
  };
}
