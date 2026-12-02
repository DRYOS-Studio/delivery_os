"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, dbErr, err, ok } from "@/lib/actions/_types";
import { requireAdminAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import {
  CompanyPayableDeleteError,
  deleteCompanyPayable,
  getCompanyPayable,
} from "@/lib/db/queries/company-payables";
import {
  createCompanyPayableSchema,
  markCompanyPayablePaidSchema,
  updateCompanyPayableSchema,
  updateDisbursementDueDateSchema,
} from "@/lib/validators/company-payable";

function revalidateFinance() {
  revalidatePath("/admin/financeiro");
  revalidatePath("/admin/dashboard");
}

export async function createCompanyPayableAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = createCompanyPayableSchema.safeParse({
    description: formData.get("description"),
    category: formData.get("category"),
    amount: formData.get("amount"),
    due_date: formData.get("due_date"),
    notes: formData.get("notes") ?? undefined,
    client_id: formData.get("client_id") || undefined,
    operation_id: formData.get("operation_id") || undefined,
    recurrence_monthly: formData.get("recurrence_monthly") ?? undefined,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const supabase = await createServer();
  const { data, error } = await supabase
    .from("company_payables")
    .insert({
      description: parsed.data.description,
      category: parsed.data.category,
      amount: parsed.data.amount,
      due_date: parsed.data.due_date,
      notes: parsed.data.notes,
      client_id: parsed.data.client_id,
      operation_id: parsed.data.operation_id,
      recurrence_monthly: parsed.data.recurrence_monthly,
    })
    .select("id")
    .single();
  if (error) return dbErr(error, "createCompanyPayable");

  revalidateFinance();
  return ok({ id: data.id });
}

export async function updateCompanyPayableAction(
  id: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const existing = await getCompanyPayable(id);
  if (!existing) return err("Conta não encontrada.", "not_found");
  if (existing.voidedAt) return err("Conta anulada não pode ser editada.");
  if (existing.paidAt) return err("Conta paga não pode ser editada.");

  const parsed = updateCompanyPayableSchema.safeParse({
    description: formData.get("description"),
    category: formData.get("category"),
    amount: formData.get("amount"),
    due_date: formData.get("due_date"),
    notes: formData.get("notes") ?? undefined,
    client_id: formData.get("client_id") || undefined,
    operation_id: formData.get("operation_id") || undefined,
    recurrence_monthly: formData.get("recurrence_monthly") ?? undefined,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const supabase = await createServer();
  const { error } = await supabase
    .from("company_payables")
    .update({
      description: parsed.data.description,
      category: parsed.data.category,
      amount: parsed.data.amount,
      due_date: parsed.data.due_date,
      notes: parsed.data.notes,
      client_id: parsed.data.client_id,
      operation_id: parsed.data.operation_id,
      recurrence_monthly: parsed.data.recurrence_monthly,
    })
    .eq("id", id);
  if (error) return dbErr(error, "updateCompanyPayable");

  revalidateFinance();
  return ok({ id });
}

export async function markCompanyPayablePaidAction(
  id: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = markCompanyPayablePaidSchema.safeParse({
    paid_at: formData.get("paid_at"),
    paid_amount: formData.get("paid_amount"),
    payment_method: formData.get("payment_method") ?? undefined,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const existing = await getCompanyPayable(id);
  if (!existing) return err("Conta não encontrada.", "not_found");
  if (existing.voidedAt) return err("Conta anulada.");
  if (existing.paidAt) return err("Já marcada como paga.");

  const supabase = await createServer();
  const { error } = await supabase
    .from("company_payables")
    .update({
      paid_at: parsed.data.paid_at,
      paid_amount: parsed.data.paid_amount,
      payment_method: parsed.data.payment_method,
    })
    .eq("id", id);
  if (error) return dbErr(error, "markCompanyPayablePaid");

  revalidateFinance();
  return ok({ id });
}

export async function undoCompanyPayablePaidAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = await createServer();
  const { error } = await supabase
    .from("company_payables")
    .update({
      paid_at: null,
      paid_amount: null,
      payment_method: null,
    })
    .eq("id", id);
  if (error) return dbErr(error, "undoCompanyPayablePaid");

  revalidateFinance();
  return ok({ id });
}

export async function deleteCompanyPayableAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;
  try {
    await deleteCompanyPayable(id);
    revalidateFinance();
    return ok({ id });
  } catch (e) {
    if (e instanceof CompanyPayableDeleteError) {
      return err(e.message, e.code);
    }
    const message = e instanceof Error ? e.message : "Falha ao excluir conta.";
    return err(message);
  }
}

export async function voidCompanyPayableAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = await createServer();
  const { error } = await supabase
    .from("company_payables")
    .update({ voided_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return dbErr(error, "voidCompanyPayable");

  revalidateFinance();
  return ok({ id });
}

export async function generateNextMonthCompanyPayableAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const existing = await getCompanyPayable(id);
  if (!existing) return err("Conta não encontrada.", "not_found");
  if (!existing.recurrenceMonthly) {
    return err("Esta conta não está marcada como recorrente mensal.");
  }
  if (existing.voidedAt) return err("Conta anulada.");

  const [y, m, d] = existing.dueDate.split("-").map(Number);
  const year = y ?? 2000;
  const month = m ?? 1;
  const day = d ?? 1;
  const next =
    month === 12
      ? { y: year + 1, m: 1 }
      : { y: year, m: month + 1 };
  const lastDay = new Date(Date.UTC(next.y, next.m, 0)).getUTCDate();
  const dueDay = Math.min(day, lastDay);
  const due = `${next.y}-${String(next.m).padStart(2, "0")}-${String(dueDay).padStart(2, "0")}`;

  const supabase = await createServer();
  const { data, error } = await supabase
    .from("company_payables")
    .insert({
      description: existing.description,
      category: existing.category,
      amount: existing.amount,
      due_date: due,
      notes: existing.notes,
      client_id: existing.clientId,
      operation_id: existing.operationId,
      recurrence_monthly: true,
    })
    .select("id")
    .single();
  if (error) return dbErr(error, "generateNextMonthCompanyPayable");

  revalidateFinance();
  return ok({ id: data.id });
}

export async function updateDisbursementDueDateAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = updateDisbursementDueDateSchema.safeParse({
    disbursement_id: formData.get("disbursement_id"),
    due_date: formData.get("due_date"),
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const supabase = await createServer();
  const { data: row, error: readErr } = await supabase
    .from("client_charge_disbursements")
    .select("id, category, referral_partner_id, paid_at")
    .eq("id", parsed.data.disbursement_id)
    .maybeSingle();
  if (readErr) return dbErr(readErr, "updateDisbursementDueDate");
  if (!row) return err("Despesa não encontrada.");
  if (row.category !== "outros" || row.referral_partner_id) {
    return err("Só despesas outros sem parceiro permitem editar vencimento.");
  }
  if (row.paid_at) return err("Despesa já paga.");

  const { error } = await supabase
    .from("client_charge_disbursements")
    .update({ due_date: parsed.data.due_date })
    .eq("id", parsed.data.disbursement_id);
  if (error) return dbErr(error, "updateDisbursementDueDate");

  revalidateFinance();
  return ok({ id: parsed.data.disbursement_id });
}