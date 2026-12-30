import type { AdminPayableRow } from "@/lib/db/queries/admin-finance-payables";
import {
  commissionAmountOnClientPayment,
  roundMoney2,
} from "@/lib/utils/commission-on-charge-payment";
import { clientChargeNetDue } from "@/lib/utils/client-charge-amount";
import { resolveOperationCostMonthlyAmount } from "@/lib/utils/operation-cost-amount";
import { operationCostCategoryLabel } from "@/lib/utils/operation-cost-category";
import type { OperationCostCategory } from "@/lib/utils/operation-cost-category";
import { computeTaxMonthlyAmount } from "@/lib/utils/operation-tax";
import { sumTaxableRevenueByOperationForMonth } from "@/lib/utils/operation-taxable-revenue";
import {
  firstDayOfMonth,
  partnerCommissionDueDateOrFallback,
} from "@/lib/utils/partner-commission-due-date";
import type { CompanyPayableRow } from "@/lib/db/queries/company-payables";
import { isOperationActiveForFinanceProjection } from "@/lib/db/queries/active-operation-ids-for-finance";
import { isAutoFixedMonthlyCommissionCost } from "@/lib/utils/operation-cost-commission-mode";

const COMPANY_CATEGORY_LABEL: Record<CompanyPayableRow["category"], string> = {
  ferramentas: "Ferramentas",
  servicos: "Serviços",
  time: "Time",
  impostos: "Impostos",
  outros: "Outros",
};

export type ForecastBuildInput = {
  asOf: string;
  monthStart: string;
  monthEnd: string;
  refYm: string;
  clientMap: Map<string, string>;
  opMap: Map<string, string>;
  confirmedRows: AdminPayableRow[];
  charges: {
    id: string;
    client_id: string;
    operation_id: string | null;
    paid_amount: number | null;
    paid_at: string | null;
    status: string;
    amount: number;
    discount_amount: number;
    competence: string;
    charge_type?: string | null;
  }[];
  operationCosts: {
    id: string;
    operation_id: string;
    category: OperationCostCategory;
    label: string;
    amount: number | null;
    commission_percent: number | null;
    commission_mode: "percent" | "fixed_monthly" | null;
    recurrence: string;
    started_at: string;
    ended_at: string | null;
    referral_partner_id: string | null;
  }[];
  commissionRules: import("@/lib/utils/partner-commission-rules").PartnerCommissionRulesContext;
  financials: {
    operation_id: string;
    monthly_recurring_revenue: number | null;
    tax_rate_pct: number | null;
  }[];
  partners: Map<string, { name: string; commission_payment_day: number | null }>;
  companyPayables: CompanyPayableRow[];
  /** Projeções só para operações ativas (não arquivadas / terminal / cliente arquivado). */
  activeOperationIds: Set<string>;
};

function lastDayOfYm(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const year = y ?? 2000;
  const month = m ?? 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
}

function monthYm(isoDate: string): string {
  return isoDate.slice(0, 7);
}

function addMonthsYm(fromDueDate: string, months: number): string {
  const [y, m, d] = fromDueDate.split("-").map(Number);
  let year = y ?? 2000;
  let month = (m ?? 1) + months;
  while (month > 12) {
    month -= 12;
    year += 1;
  }
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(d ?? 1, lastDay);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function confirmedDisbursementKeys(confirmed: AdminPayableRow[]): Set<string> {
  const keys = new Set<string>();
  for (const r of confirmed) {
    if (r.origin !== "disbursement" || !r.clientChargeId) continue;
    keys.add(`${r.clientChargeId}`);
  }
  return keys;
}

function companyDueInMonth(
  payables: CompanyPayableRow[],
  ym: string,
): Set<string> {
  const s = new Set<string>();
  for (const p of payables) {
    if (p.voidedAt) continue;
    if (monthYm(p.dueDate) === ym) {
      s.add(`${p.description}|${p.dueDate}|${p.amount}`);
    }
  }
  return s;
}

function costActiveInMonth(
  startedAt: string,
  endedAt: string | null,
  monthStart: string,
  monthEnd: string,
): boolean {
  if (startedAt > monthEnd) return false;
  if (endedAt && endedAt < monthStart) return false;
  return true;
}

export function buildFinancePayableForecasts(
  input: ForecastBuildInput,
): AdminPayableRow[] {
  const rows: AdminPayableRow[] = [];
  const refYm = input.refYm;
  const monthEnd = lastDayOfYm(refYm);
  const finByOp = new Map(
    input.financials.map((f) => [
      f.operation_id,
      {
        mrr: f.monthly_recurring_revenue,
        tax: f.tax_rate_pct,
      },
    ]),
  );

  const disbCharges = confirmedDisbursementKeys(input.confirmedRows);
  const activeOps = input.activeOperationIds;

  // Comissões previstas: cobrança ainda sem pagamento do cliente
  for (const ch of input.charges) {
    if (ch.status === "cancelada") continue;
    if (!ch.operation_id) continue;
    if (!isOperationActiveForFinanceProjection(ch.operation_id, activeOps)) continue;
    const paid = ch.paid_amount ?? 0;
    if (paid > 0) continue;
    const netDue = clientChargeNetDue(ch.amount, ch.discount_amount);
    if (netDue <= 0) continue;

    for (const cost of input.operationCosts) {
      if (!isOperationActiveForFinanceProjection(cost.operation_id, activeOps))
        continue;
      if (cost.operation_id !== ch.operation_id) continue;
      if (cost.category !== "comissoes") continue;
      if (cost.recurrence !== "mensal" && cost.recurrence !== "unica") continue;
      if (!costActiveInMonth(cost.started_at, cost.ended_at, input.monthStart, monthEnd))
        continue;
      const pct = cost.commission_percent;
      if (!pct || pct <= 0) continue;
      const partnerId = cost.referral_partner_id;
      if (!partnerId) continue;

      const amount = roundMoney2(
        commissionAmountOnClientPayment(netDue, pct, undefined, input.commissionRules),
      );
      if (amount <= 0) continue;

      const generatingMonth = firstDayOfMonth(ch.competence);
      const paymentDay = input.partners.get(partnerId)?.commission_payment_day;
      const dueDate =
        partnerCommissionDueDateOrFallback(paymentDay, generatingMonth) ??
        monthEnd;

      if (dueDate < input.monthStart || dueDate > monthEnd) continue;

      rows.push({
        id: `fc-ch-${ch.id}-${cost.id}`,
        origin: "disbursement",
        payee: input.partners.get(partnerId)?.name ?? "Parceiro",
        category: "Comissão (prevista)",
        clientId: ch.client_id,
        clientName: input.clientMap.get(ch.client_id) ?? null,
        operationId: ch.operation_id,
        operationName: input.opMap.get(ch.operation_id) ?? null,
        referralPartnerId: partnerId,
        dueDate,
        amount,
        paidAt: null,
        paidAmount: null,
        paymentMethod: null,
        uiStatus: "prevista",
        sourceId: cost.id,
        clientChargeId: ch.id,
        disbursementCategory: "comissao",
        companyPayable: null,
        isForecast: true,
      });
    }
  }

  // Comissão fixa mensal prevista: mensalidades em aberto, vencimento no mês (como %).
  const fixedForecastKeys = new Set<string>();
  if (input.commissionRules.rulesV2Activated) {
    for (const ch of input.charges) {
      if (ch.status === "cancelada") continue;
      if (!ch.operation_id) continue;
      if (!isOperationActiveForFinanceProjection(ch.operation_id, activeOps))
        continue;
      const paid = ch.paid_amount ?? 0;
      if (paid > 0) continue;
      if (ch.charge_type && ch.charge_type !== "mensalidade") continue;

      for (const cost of input.operationCosts) {
        if (!isOperationActiveForFinanceProjection(cost.operation_id, activeOps))
          continue;
        if (cost.operation_id !== ch.operation_id) continue;
        if (cost.category !== "comissoes") continue;
        if (cost.recurrence !== "mensal") continue;
        if (
          !costActiveInMonth(
            cost.started_at,
            cost.ended_at,
            input.monthStart,
            monthEnd,
          )
        )
          continue;
        if (
          !isAutoFixedMonthlyCommissionCost({
            category: cost.category,
            commissionPercent: cost.commission_percent,
            amount: cost.amount,
            commissionMode: cost.commission_mode,
          })
        )
          continue;
        const partnerId = cost.referral_partner_id;
        if (!partnerId) continue;

        const dedupeKey = `${cost.id}|${ch.competence}`;
        if (fixedForecastKeys.has(dedupeKey)) continue;
        fixedForecastKeys.add(dedupeKey);

        const amount = roundMoney2(cost.amount ?? 0);
        if (amount <= 0) continue;

        const generatingMonth = firstDayOfMonth(ch.competence);
        const paymentDay =
          input.partners.get(partnerId)?.commission_payment_day;
        const dueDate =
          partnerCommissionDueDateOrFallback(paymentDay, generatingMonth) ??
          monthEnd;
        if (dueDate < input.monthStart || dueDate > monthEnd) continue;

        rows.push({
          id: `fc-fix-${ch.id}-${cost.id}`,
          origin: "disbursement",
          payee: input.partners.get(partnerId)?.name ?? "Parceiro",
          category: "Comissão fixa (prevista)",
          clientId: ch.client_id,
          clientName: input.clientMap.get(ch.client_id) ?? null,
          operationId: ch.operation_id,
          operationName: input.opMap.get(ch.operation_id) ?? null,
          referralPartnerId: partnerId,
          dueDate,
          amount,
          paidAt: null,
          paidAmount: null,
          paymentMethod: null,
          uiStatus: "prevista",
          sourceId: cost.id,
          clientChargeId: ch.id,
          disbursementCategory: "comissao",
          companyPayable: null,
          isForecast: true,
        });
      }
    }
  }

  // Custos mensais de operação (exceto comissão já no recebimento) + imposto
  for (const cost of input.operationCosts) {
    if (!isOperationActiveForFinanceProjection(cost.operation_id, activeOps))
      continue;
    if (cost.category === "comissoes") continue;
    if (cost.recurrence !== "mensal") continue;
    if (!costActiveInMonth(cost.started_at, cost.ended_at, input.monthStart, monthEnd))
      continue;

    const fin = finByOp.get(cost.operation_id);
    const monthly = resolveOperationCostMonthlyAmount(
      {
        category: cost.category,
        amount: cost.amount,
        commissionPercent: cost.commission_percent,
        commissionMode: cost.commission_mode,
      },
      { chargedRevenue: fin?.mrr ?? null, taxRatePct: fin?.tax ?? null },
      input.commissionRules,
    );
    if (monthly <= 0) continue;

    const dueDate = monthEnd;
    const opClients = input.confirmedRows.find(
      (r) => r.operationId === cost.operation_id,
    );

    rows.push({
      id: `fc-oc-${cost.id}-${refYm}`,
      origin: "company",
      payee: cost.label,
      category: operationCostCategoryLabel(cost.category),
      clientId: opClients?.clientId ?? null,
      clientName: opClients?.clientName ?? null,
      operationId: cost.operation_id,
      operationName: input.opMap.get(cost.operation_id) ?? null,
      referralPartnerId: null,
      dueDate,
      amount: monthly,
      paidAt: null,
      paidAmount: null,
      paymentMethod: null,
      uiStatus: "prevista",
      sourceId: cost.id,
      clientChargeId: null,
      disbursementCategory: null,
      companyPayable: null,
      isForecast: true,
    });
  }

  const taxBaseByOp = sumTaxableRevenueByOperationForMonth(
    input.charges.map((ch) => ({
      operation_id: ch.operation_id,
      status: ch.status,
      competence: ch.competence,
      amount: ch.amount,
      discount_amount: ch.discount_amount,
    })),
    refYm,
  );

  for (const fin of input.financials) {
    if (!isOperationActiveForFinanceProjection(fin.operation_id, activeOps))
      continue;
    const taxable = taxBaseByOp.get(fin.operation_id) ?? 0;
    const tax = computeTaxMonthlyAmount(taxable, fin.tax_rate_pct);
    if (tax <= 0) continue;
    const dueDate = monthEnd;
    const already = input.confirmedRows.some(
      (r) =>
        r.origin === "company" &&
        r.operationId === fin.operation_id &&
        r.category === "Impostos" &&
        monthYm(r.dueDate) === refYm,
    );
    if (already) continue;

    rows.push({
      id: `fc-tax-${fin.operation_id}-${refYm}`,
      origin: "company",
      payee: "Imposto operação",
      category: "Impostos",
      clientId: null,
      clientName: null,
      operationId: fin.operation_id,
      operationName: input.opMap.get(fin.operation_id) ?? null,
      referralPartnerId: null,
      dueDate,
      amount: tax,
      paidAt: null,
      paidAmount: null,
      paymentMethod: null,
      uiStatus: "prevista",
      sourceId: fin.operation_id,
      clientChargeId: null,
      disbursementCategory: null,
      companyPayable: null,
      isForecast: true,
    });
  }

  const existingCompany = companyDueInMonth(input.companyPayables, refYm);

  for (const tpl of input.companyPayables) {
    if (!tpl.recurrenceMonthly || tpl.voidedAt) continue;
    if (
      !isOperationActiveForFinanceProjection(tpl.operationId, activeOps)
    ) {
      continue;
    }

    let due = tpl.dueDate;
    let guard = 0;
    while (due < input.monthStart && guard < 240) {
      due = addMonthsYm(due, 1);
      guard += 1;
    }
    while (due >= input.monthStart && due <= input.monthEnd) {
      const key = `${tpl.description}|${due}|${tpl.amount}`;
      if (!existingCompany.has(key)) {
        rows.push({
          id: `fc-co-${tpl.id}-${due}`,
          origin: "company",
          payee: tpl.description,
          category: COMPANY_CATEGORY_LABEL[tpl.category],
          clientId: tpl.clientId,
          clientName: tpl.clientId
            ? (input.clientMap.get(tpl.clientId) ?? null)
            : null,
          operationId: tpl.operationId,
          operationName: tpl.operationId
            ? (input.opMap.get(tpl.operationId) ?? null)
            : null,
          referralPartnerId: null,
          dueDate: due,
          amount: tpl.amount,
          paidAt: null,
          paidAmount: null,
          paymentMethod: null,
          uiStatus: "prevista",
          sourceId: tpl.id,
          clientChargeId: null,
          disbursementCategory: null,
          companyPayable: tpl,
          isForecast: true,
        });
      }
      due = addMonthsYm(due, 1);
    }
  }

  // Evita prevista de comissão se já há disbursement na cobrança
  return rows.filter((r) => {
    if (!r.isForecast || r.disbursementCategory !== "comissao") return true;
    if (!r.clientChargeId) return true;
    return !disbCharges.has(r.clientChargeId);
  });
}