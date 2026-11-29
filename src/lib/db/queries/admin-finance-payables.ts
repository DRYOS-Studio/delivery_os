import { createServer } from "@/lib/db/client";
import { firstDayOfMonth } from "@/lib/utils/partner-commission-due-date";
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
};

export type AdminPayablesSummary = {
  asOfDate: string;
  monthStart: string;
  monthEnd: string;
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
  asOf: string = calendarDateLocalToday(),
): Promise<{ rows: AdminPayableRow[]; summary: AdminPayablesSummary }> {
  const supabase = await createServer();
  const { start, end } = monthBounds(asOf.slice(0, 7));

  const [disbRes, companyRows, clientsRes, opsRes] = await Promise.all([
    supabase
      .from("client_charge_disbursements")
      .select(
        `id, client_charge_id, client_id, category, amount, description, referral_partner_id, paid_at, due_date,
        referral_partners(name, commission_payment_day),
        client_charges(paid_at, operation_id)`,
      ),
    listCompanyPayables(),
    supabase.from("clients").select("id, name"),
    supabase.from("operations").select("id, name"),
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

  const rows: AdminPayableRow[] = [];
  const commissionDueCache = new Map<string, string | null>();

  async function commissionDueDate(
    paymentDay: number | null | undefined,
    generatingMonth: string,
  ): Promise<string | null> {
    const key = `${paymentDay ?? "null"}|${generatingMonth}`;
    if (commissionDueCache.has(key)) {
      return commissionDueCache.get(key) ?? null;
    }
    const { data, error } = await supabase.rpc(
      "partner_commission_payment_due_date",
      {
        p_payment_day: (paymentDay ?? null) as number | null,
        p_generating_month: generatingMonth,
      },
    );
    if (error) throw new Error(error.message);
    const due = data as string | null;
    commissionDueCache.set(key, due);
    return due;
  }

  for (const raw of (disbRes.data ?? []) as unknown as RawDisbursement[]) {
    const chargePaidAt = raw.client_charges?.paid_at ?? null;
    if (!chargePaidAt) continue;

    const generatingMonth = firstDayOfMonth(chargePaidAt);
    let dueDate: string;
    if (raw.category === "comissao" && raw.referral_partner_id) {
      dueDate =
        (await commissionDueDate(
          raw.referral_partners?.commission_payment_day,
          generatingMonth,
        )) ?? generatingMonth;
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

  let toPayThisMonth = 0;
  let paidThisMonth = 0;
  let overdueTotal = 0;

  for (const r of rows) {
    if (!r.paidAt && r.dueDate >= start && r.dueDate <= end) {
      toPayThisMonth += r.amount;
    }
    if (r.paidAt && r.paidAt >= start && r.paidAt <= end && (r.paidAmount ?? 0) > 0) {
      paidThisMonth += r.paidAmount ?? r.amount;
    }
    if (!r.paidAt && r.dueDate < asOf) {
      overdueTotal += r.amount;
    }
  }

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
      toPayThisMonth,
      paidThisMonth,
      overdueTotal,
    },
  };
}