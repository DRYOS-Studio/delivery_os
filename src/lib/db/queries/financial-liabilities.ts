import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  competenceMonthFromYm,
  competenceYmFromDate,
} from "@/lib/utils/competence-month";

export type FinancialLiabilityKind =
  Database["public"]["Enums"]["financial_liability_kind"];
export type FinancialLiabilityStatus =
  Database["public"]["Enums"]["financial_liability_status"];

export type FinancialLiabilityRow = {
  id: string;
  name: string;
  creditor: string;
  kind: FinancialLiabilityKind;
  originalAmount: number;
  remainingBalance: number;
  monthlyInterestRate: number | null;
  totalInstallments: number | null;
  remainingInstallments: number | null;
  installmentAmount: number | null;
  dueDay: number | null;
  startDate: string | null;
  status: FinancialLiabilityStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

type Db = SupabaseClient<Database>;

const SELECT =
  "id, name, creditor, kind, original_amount, remaining_balance, monthly_interest_rate, total_installments, remaining_installments, installment_amount, due_day, start_date, status, notes, created_at, updated_at";

type Raw = Database["public"]["Tables"]["financial_liabilities"]["Row"];

function mapRow(r: Raw): FinancialLiabilityRow {
  return {
    id: r.id,
    name: r.name,
    creditor: r.creditor,
    kind: r.kind,
    originalAmount: Number(r.original_amount),
    remainingBalance: Number(r.remaining_balance),
    monthlyInterestRate:
      r.monthly_interest_rate === null
        ? null
        : Number(r.monthly_interest_rate),
    totalInstallments: r.total_installments,
    remainingInstallments: r.remaining_installments,
    installmentAmount:
      r.installment_amount === null ? null : Number(r.installment_amount),
    dueDay: r.due_day,
    startDate: r.start_date,
    status: r.status,
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function listFinancialLiabilities(
  client?: Db,
): Promise<FinancialLiabilityRow[]> {
  const supabase = client ?? (await createServer());
  const { data, error } = await supabase
    .from("financial_liabilities")
    .select(SELECT)
    .order("status", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw new Error(`listFinancialLiabilities: ${error.message}`);
  return ((data ?? []) as Raw[]).map(mapRow);
}

export async function getFinancialLiability(
  id: string,
  client?: Db,
): Promise<FinancialLiabilityRow | null> {
  const supabase = client ?? (await createServer());
  const { data, error } = await supabase
    .from("financial_liabilities")
    .select(SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`getFinancialLiability: ${error.message}`);
  if (!data) return null;
  return mapRow(data as Raw);
}

function liabilityPayableCategory(
  kind: FinancialLiabilityKind,
): Database["public"]["Enums"]["account_payable_category"] {
  if (kind === "parcelamento_imposto") return "impostos";
  if (kind === "cartao_parcelado" || kind === "fornecedor") return "servicos";
  return "outros";
}

function dueDateForCompetence(dueDay: number, competenceIso: string): string {
  const [y, m] = competenceIso.split("-").map(Number);
  const year = y ?? 2000;
  const month = m ?? 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(Math.max(dueDay, 1), last);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export type GenerateLiabilityPayableResult = {
  createdId: string | null;
  skippedReason: string | null;
};

export async function generateLiabilityPayableForMonth(
  liabilityId: string,
  competenceMonthIso: string,
  client?: Db,
): Promise<GenerateLiabilityPayableResult> {
  const supabase = client ?? (await createServer());
  const liability = await getFinancialLiability(liabilityId, supabase);
  if (!liability) throw new Error("Passivo não encontrado.");
  if (liability.status !== "ativo") {
    return { createdId: null, skippedReason: "not_active" };
  }
  const amount =
    liability.installmentAmount ?? liability.remainingBalance;
  if (amount <= 0) {
    return { createdId: null, skippedReason: "no_amount" };
  }
  const competence_month = competenceMonthFromYm(
    competenceYmFromDate(competenceMonthIso),
  );
  const due_day = liability.dueDay ?? 10;
  const due_date = dueDateForCompetence(due_day, competence_month);

  const { data: existing } = await supabase
    .from("accounts_payable")
    .select("id")
    .eq("liability_id", liabilityId)
    .eq("competence_month", competence_month)
    .neq("status", "cancelada")
    .maybeSingle();
  if (existing?.id) {
    return { createdId: null, skippedReason: "already_exists" };
  }

  const { data, error } = await supabase
    .from("accounts_payable")
    .insert({
      description: `Parcela — ${liability.name}`,
      category: liabilityPayableCategory(liability.kind),
      kind: "other",
      competence_month,
      due_date,
      amount,
      status: "prevista",
      liability_id: liabilityId,
      auto_generated: true,
      notes: liability.creditor,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") {
      return { createdId: null, skippedReason: "already_exists" };
    }
    throw new Error(`generateLiabilityPayableForMonth: ${error.message}`);
  }
  return { createdId: data.id, skippedReason: null };
}

export async function applyLiabilityBalanceOnPayablePaid(
  liabilityId: string,
  paidAmount: number,
  client?: Db,
): Promise<void> {
  const supabase = client ?? (await createServer());
  const liability = await getFinancialLiability(liabilityId, supabase);
  if (!liability || liability.status !== "ativo") return;

  const newBalance = Math.max(
    0,
    Math.round((liability.remainingBalance - paidAmount) * 100) / 100,
  );
  const remainingInstallments =
    liability.remainingInstallments === null
      ? null
      : Math.max(0, liability.remainingInstallments - 1);
  const status: FinancialLiabilityStatus =
    newBalance <= 0 ? "quitado" : liability.status;

  const { error } = await supabase
    .from("financial_liabilities")
    .update({
      remaining_balance: newBalance,
      remaining_installments: remainingInstallments,
      status,
    })
    .eq("id", liabilityId);
  if (error) {
    throw new Error(`applyLiabilityBalanceOnPayablePaid: ${error.message}`);
  }
}

export async function insertFinancialLiability(
  input: Omit<Raw, "id" | "created_at" | "updated_at">,
  client?: Db,
): Promise<FinancialLiabilityRow> {
  const supabase = client ?? (await createServer());
  const { data, error } = await supabase
    .from("financial_liabilities")
    .insert(input)
    .select(SELECT)
    .single();
  if (error) throw new Error(`insertFinancialLiability: ${error.message}`);
  return mapRow(data as Raw);
}

export async function updateFinancialLiability(
  id: string,
  patch: Database["public"]["Tables"]["financial_liabilities"]["Update"],
  client?: Db,
): Promise<FinancialLiabilityRow> {
  const supabase = client ?? (await createServer());
  const { data, error } = await supabase
    .from("financial_liabilities")
    .update(patch)
    .eq("id", id)
    .select(SELECT)
    .single();
  if (error) throw new Error(`updateFinancialLiability: ${error.message}`);
  return mapRow(data as Raw);
}