import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";

type Db = SupabaseClient<Database>;

export type CompanyPayableCategory =
  Database["public"]["Enums"]["company_payable_category"];

export type CompanyPayableRow = {
  id: string;
  description: string;
  category: CompanyPayableCategory;
  amount: number;
  dueDate: string;
  paidAt: string | null;
  paidAmount: number | null;
  paymentMethod: string | null;
  notes: string | null;
  clientId: string | null;
  operationId: string | null;
  recurrenceMonthly: boolean;
  voidedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type Raw = {
  id: string;
  description: string;
  category: CompanyPayableCategory;
  amount: number;
  due_date: string;
  paid_at: string | null;
  paid_amount: number | null;
  payment_method: string | null;
  notes: string | null;
  client_id: string | null;
  operation_id: string | null;
  recurrence_monthly: boolean;
  voided_at: string | null;
  created_at: string;
  updated_at: string;
};

const SELECT =
  "id, description, category, amount, due_date, paid_at, paid_amount, payment_method, notes, client_id, operation_id, recurrence_monthly, voided_at, created_at, updated_at";

function mapRow(r: Raw): CompanyPayableRow {
  return {
    id: r.id,
    description: r.description,
    category: r.category,
    amount: Number(r.amount),
    dueDate: r.due_date,
    paidAt: r.paid_at,
    paidAmount:
      r.paid_amount === null || r.paid_amount === undefined
        ? null
        : Number(r.paid_amount),
    paymentMethod: r.payment_method,
    notes: r.notes,
    clientId: r.client_id,
    operationId: r.operation_id,
    recurrenceMonthly: r.recurrence_monthly,
    voidedAt: r.voided_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function listCompanyPayables(
  client?: Db,
): Promise<CompanyPayableRow[]> {
  const supabase = client ?? (await createServer());
  const { data, error } = await supabase
    .from("company_payables")
    .select(SELECT)
    .is("voided_at", null)
    .order("due_date", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Raw[]).map(mapRow);
}

export class CompanyPayableDeleteError extends Error {
  constructor(
    message: string,
    readonly code: "not_found" | "paid" | "voided",
  ) {
    super(message);
    this.name = "CompanyPayableDeleteError";
  }
}

/** Hard delete — só conta não paga e não anulada (como delete_task). */
export async function deleteCompanyPayable(
  id: string,
  client?: Db,
): Promise<void> {
  const supabase = client ?? (await createServer());
  const existing = await getCompanyPayable(id, supabase);
  if (!existing) {
    throw new CompanyPayableDeleteError("Conta não encontrada.", "not_found");
  }
  if (existing.voidedAt) {
    throw new CompanyPayableDeleteError("Conta já anulada.", "voided");
  }
  if (existing.paidAt) {
    throw new CompanyPayableDeleteError(
      "Conta paga não pode ser excluída.",
      "paid",
    );
  }
  const { error } = await supabase.from("company_payables").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function getCompanyPayable(
  id: string,
  client?: Db,
): Promise<CompanyPayableRow | null> {
  const supabase = client ?? (await createServer());
  const { data, error } = await supabase
    .from("company_payables")
    .select(SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return mapRow(data as Raw);
}