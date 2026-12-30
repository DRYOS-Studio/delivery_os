import { createServer } from "@/lib/db/client";
import { loadPartnerCommissionRulesContext } from "@/lib/db/partner-commission-settings";
import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";

type Db = SupabaseClient<Database>;
import { operationIdsActiveForFinanceFromRows } from "@/lib/db/queries/active-operation-ids-for-finance";
import { buildFinancePayableForecasts } from "@/lib/db/queries/admin-finance-payables-forecast";
import type { OperationCostCategory } from "@/lib/utils/operation-cost-category";
import {
  firstDayOfMonth,
  partnerCommissionDueDateOrFallback,
} from "@/lib/utils/partner-commission-due-date";
import {
  payableUiStatus,
  type PayableUiStatus,
} from "@/lib/utils/finance-payable-status";
import { calendarDateLocalToday } from "@/lib/utils/calendar-date";
import {
  type CompanyPayableRow,
  listCompanyPayables,
} from "@/lib/db/queries/company-payables";

export type PayableOrigin = "disbursement" | "company";

export type AdminPayableRow = {
  id: string;
  origin: PayableOrigin;
  payee: string;
  category: string;
  clientId: string | null;
  clientName: string | null;
  operationId: string | null;
  operationName: string | null;
  referralPartnerId: string | null;
  dueDate: string;
  amount: number;
  paidAt: string | null;
  paidAmount: number | null;
  paymentMethod: string | null;
  uiStatus: PayableUiStatus;
  /** ID da despesa ou conta empresa para ações */
  sourceId: string;
  clientChargeId: string | null;
  disbursementCategory: "comissao" | "outros" | null;
  companyPayable: CompanyPayableRow | null;
  isForecast?: boolean;
};

export type AdminPayablesSummary = {
  asOfDate: string;
  monthStart: string;
  monthEnd: string;
  /** Confirmadas (despesas lançadas) a pagar no mês */
  toPayConfirmedThisMonth: number;
  /** Projeções ainda não lançadas */
  forecastThisMonth: number;
  /** Legado: soma confirmado + previsto a pagar no mês */
  toPayThisMonth: number;
  paidThisMonth: number;
  overdueTotal: number;
};

function monthBounds(refYm: string): { start: string; end: string } {
  const [y, m] = refYm.split("-");
  const year = Number(y);
  const month = Number(m);
  const start = `${y}-${m}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const end = `${y}-${m}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}

type RawDisbursement = {
  id: string;
  client_charge_id: string;
  client_id: string;
  category: "comissao" | "outros";
  amount: number;
  description: string | null;
  referral_partner_id: string | null;
  paid_at: string | null;
  due_date: string | null;
  referral_partners: {
    name: string;
    commission_payment_day: number | null;
  } | null;
  client_charges: {
    paid_at: string | null;
    operation_id: string | null;
  } | null;
};

const COMPANY_CATEGORY_LABEL: Record<
  CompanyPayableRow["category"],
  string
> = {
  ferramentas: "Ferramentas",
  servicos: "Serviços",
  time: "Time",
  impostos: "Impostos",
  outros: "Outros",
};

export async function listAdminPayables(
  client?: Db,
  asOf: string = calendarDateLocalToday(),
): Promise<{ rows: AdminPayableRow[]; summary: AdminPayablesSummary }> {
  const supabase = client ?? (await createServer());
  const { start, end } = monthBounds(asOf.slice(0, 7));

  const [disbRes, companyRows, clientsRes, opsRes] = await Promise.all([
    supabase
      .from("client_charge_disbursements")
      .select(
        `id, client_charge_id, client_id, category, amount, description, referral_partner_id, paid_at, due_date,
        referral_partners(name, commission_payment_day),
        client_charges(paid_at, operation_id)`,
      ),
    listCompanyPayables(supabase),
    supabase.from("clients").select("id, name"),
    supabase
      .from("operations")
      .select("id, name, archived_at, status, client:clients!inner(archived_at)"),
  ]);

  if (disbRes.error) throw new Error(disbRes.error.message);
  if (clientsRes.error) throw new Error(clientsRes.error.message);
  if (opsRes.error) throw new Error(opsRes.error.message);

  const clientMap = new Map(
    (clientsRes.data ?? []).map((c) => [c.id, c.name as string]),
  );
  const opMap = new Map(
    (opsRes.data ?? []).map((o) => [o.id, o.name as string]),
  );
  const activeOperationIds = operationIdsActiveForFinanceFromRows(
    (opsRes.data ?? []) as {
      id: string;
      archived_at: string | null;
      status: string;
      client:
        | { archived_at: string | null }
        | { archived_at: string | null }[];
    }[],
  );

  const rows: AdminPayableRow[] = [];

  for (const raw of (disbRes.data ?? []) as unknown as RawDisbursement[]) {
    const chargePaidAt = raw.client_charges?.paid_at ?? null;
    if (!chargePaidAt) continue;

    const generatingMonth = firstDayOfMonth(chargePaidAt);
    let dueDate: string;
    if (raw.category === "comissao") {
      dueDate =
        raw.due_date ??
        partnerCommissionDueDateOrFallback(
          raw.referral_partners?.commission_payment_day,
          generatingMonth,
        ) ??
        chargePaidAt;
    } else {
      dueDate = raw.due_date ?? chargePaidAt;
    }

    const payee =
      raw.category === "comissao"
        ? (raw.referral_partners?.name ?? "Parceiro")
        : raw.description?.trim() || "Despesa do recebimento";

    const opId = raw.client_charges?.operation_id ?? null;
    const paidAt = raw.paid_at;
    const uiStatus = payableUiStatus(dueDate, paidAt, asOf);

    rows.push({
      id: `disb-${raw.id}`,
      origin: "disbursement",
      payee,
      category:
        raw.category === "comissao" ? "Comissão parceiro" : "Despesa recebimento",
      clientId: raw.client_id,
      clientName: clientMap.get(raw.client_id) ?? null,
      operationId: opId,
      operationName: opId ? (opMap.get(opId) ?? null) : null,
      referralPartnerId: raw.referral_partner_id,
      dueDate,
      amount: Number(raw.amount),
      paidAt,
      paidAmount: paidAt ? Number(raw.amount) : null,
      paymentMethod: null,
      uiStatus,
      sourceId: raw.id,
      clientChargeId: raw.client_charge_id,
      disbursementCategory: raw.category,
      companyPayable: null,
    });
  }

  for (const cp of companyRows) {
    const uiStatus = payableUiStatus(cp.dueDate, cp.paidAt, asOf);
    rows.push({
      id: `co-${cp.id}`,
      origin: "company",
      payee: cp.description,
      category: COMPANY_CATEGORY_LABEL[cp.category],
      clientId: cp.clientId,
      clientName: cp.clientId ? (clientMap.get(cp.clientId) ?? null) : null,
      operationId: cp.operationId,
      operationName: cp.operationId
        ? (opMap.get(cp.operationId) ?? null)
        : null,
      referralPartnerId: null,
      dueDate: cp.dueDate,
      amount: cp.amount,
      paidAt: cp.paidAt,
      paidAmount: cp.paidAmount,
      paymentMethod: cp.paymentMethod,
      uiStatus,
      sourceId: cp.id,
      clientChargeId: null,
      disbursementCategory: null,
      companyPayable: cp,
    });
  }

  const refYm = asOf.slice(0, 7);

  const [chargesRes, costsRes, finRes, partnersRes, commissionRules] =
    await Promise.all([
    supabase
      .from("client_charges")
      .select(
        "id, client_id, operation_id, paid_amount, paid_at, status, amount, discount_amount, competence, charge_type",
      )
      .neq("status", "cancelada"),
    supabase
      .from("operation_costs")
      .select(
        "id, operation_id, category, label, amount, commission_percent, commission_mode, recurrence, started_at, ended_at, referral_partner_id",
      )
      .is("voided_at", null),
    supabase
      .from("operation_financials")
      .select("operation_id, monthly_recurring_revenue, tax_rate_pct"),
    supabase
      .from("referral_partners")
      .select("id, name, commission_payment_day")
      .is("archived_at", null),
    loadPartnerCommissionRulesContext(supabase),
  ]);

  if (chargesRes.error) throw new Error(chargesRes.error.message);
  if (costsRes.error) throw new Error(costsRes.error.message);
  if (finRes.error) throw new Error(finRes.error.message);
  if (partnersRes.error) throw new Error(partnersRes.error.message);

  const partnerMap = new Map(
    (partnersRes.data ?? []).map((p) => [
      p.id as string,
      {
        name: p.name as string,
        commission_payment_day: p.commission_payment_day as number | null,
      },
    ]),
  );

  const forecastRows = buildFinancePayableForecasts({
    asOf,
    monthStart: start,
    monthEnd: end,
    refYm,
    clientMap,
    opMap,
    confirmedRows: rows,
    charges: (chargesRes.data ?? []).map((c) => ({
      id: c.id as string,
      client_id: c.client_id as string,
      operation_id: c.operation_id as string | null,
      paid_amount:
        c.paid_amount === null || c.paid_amount === undefined
          ? null
          : Number(c.paid_amount),
      paid_at: c.paid_at as string | null,
      status: c.status as string,
      amount: Number(c.amount),
      discount_amount: Number(c.discount_amount ?? 0),
      competence: c.competence as string,
      charge_type: (c.charge_type as string | null) ?? null,
    })),
    operationCosts: (costsRes.data ?? []).map((c) => ({
      id: c.id as string,
      operation_id: c.operation_id as string,
      category: c.category as OperationCostCategory,
      label: c.label as string,
      amount:
        c.amount === null || c.amount === undefined ? null : Number(c.amount),
      commission_percent:
        c.commission_percent === null || c.commission_percent === undefined
          ? null
          : Number(c.commission_percent),
      commission_mode: (c.commission_mode ?? null) as
        | "percent"
        | "fixed_monthly"
        | null,
      recurrence: c.recurrence as string,
      started_at: c.started_at as string,
      ended_at: c.ended_at as string | null,
      referral_partner_id: c.referral_partner_id as string | null,
    })),
    financials: (finRes.data ?? []).map((f) => ({
      operation_id: f.operation_id as string,
      monthly_recurring_revenue:
        f.monthly_recurring_revenue === null ||
        f.monthly_recurring_revenue === undefined
          ? null
          : Number(f.monthly_recurring_revenue),
      tax_rate_pct:
        f.tax_rate_pct === null || f.tax_rate_pct === undefined
          ? null
          : Number(f.tax_rate_pct),
    })),
    partners: partnerMap,
    companyPayables: companyRows,
    activeOperationIds,
    commissionRules,
  });

  rows.push(...forecastRows);

  let toPayConfirmedThisMonth = 0;
  let forecastThisMonth = 0;
  let paidThisMonth = 0;
  let overdueTotal = 0;

  for (const r of rows) {
    if (!r.paidAt && r.dueDate >= start && r.dueDate <= end) {
      if (r.isForecast) forecastThisMonth += r.amount;
      else toPayConfirmedThisMonth += r.amount;
    }
    if (r.paidAt && r.paidAt >= start && r.paidAt <= end && (r.paidAmount ?? 0) > 0) {
      paidThisMonth += r.paidAmount ?? r.amount;
    }
    if (!r.paidAt && !r.isForecast && r.dueDate < asOf) {
      overdueTotal += r.amount;
    }
  }

  const toPayThisMonth = toPayConfirmedThisMonth + forecastThisMonth;

  rows.sort((a, b) => {
    const aLate = !a.paidAt && a.dueDate < asOf ? 0 : 1;
    const bLate = !b.paidAt && b.dueDate < asOf ? 0 : 1;
    if (aLate !== bLate) return aLate - bLate;
    return a.dueDate.localeCompare(b.dueDate);
  });

  return {
    rows,
    summary: {
      asOfDate: asOf,
      monthStart: start,
      monthEnd: end,
      toPayConfirmedThisMonth,
      forecastThisMonth,
      toPayThisMonth,
      paidThisMonth,
      overdueTotal,
    },
  };
}