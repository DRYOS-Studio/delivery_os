"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, dbErr, err, ok } from "@/lib/actions/_types";
import { requireAdminAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import {
  deleteAccountPayable,
  getAccountPayable,
} from "@/lib/db/queries/accounts-payable";
import { generateMonthlyAccountsPayable } from "@/lib/db/queries/accounts-payable-generate";
import { applyLiabilityBalanceOnPayablePaid } from "@/lib/db/queries/financial-liabilities";
import {
  createAccountPayableSchema,
  generateMonthlyPayablesSchema,
  markAccountPayablePaidSchema,
  updateAccountPayableSchema,
} from "@/lib/validators/account-payable";

function revalidateFinance() {
  revalidatePath("/admin/financeiro");
  revalidatePath("/admin/dashboard");
}

export async function createAccountPayableAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const rawCategory = formData.get("category");
  if (
    typeof rawCategory === "string" &&
    rawCategory.trim().toLowerCase().replace(/_/g, " ") === "a classificar"
  ) {
    return err("Escolha uma categoria válida (não use «A classificar»).");
  }

  const parsed = createAccountPayableSchema.safeParse({
    description: formData.get("description"),
    category: formData.get("category"),
    kind: formData.get("kind") ?? "other",
    competence_month: formData.get("competence_month"),
    due_date: formData.get("due_date"),
    amount: formData.get("amount"),
    operation_id: formData.get("operation_id") || undefined,
    operation_cost_id: formData.get("operation_cost_id") || undefined,
    notes: formData.get("notes") ?? undefined,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const supabase = await createServer();
  const { data, error } = await supabase
    .from("accounts_payable")
    .insert({
      description: parsed.data.description,
      category: parsed.data.category,
      kind: parsed.data.kind,
      competence_month: parsed.data.competence_month,
      due_date: parsed.data.due_date,
      amount: parsed.data.amount,
      status: "prevista",
      operation_id: parsed.data.operation_id,
      operation_cost_id: parsed.data.operation_cost_id,
      notes: parsed.data.notes,
      auto_generated: false,
    })
    .select("id")
    .single();
  if (error) return dbErr(error, "createAccountPayable");

  revalidateFinance();
  return ok({ id: data.id });
}

export async function updateAccountPayableAction(
  id: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const existing = await getAccountPayable(id);
  if (!existing) return err("Lançamento não encontrado.", "not_found");
  if (existing.status === "paga") {
    return err("Lançamento pago não pode ser editado; desfaça a baixa primeiro.");
  }
  if (existing.status === "cancelada") {
    return err("Lançamento cancelado não pode ser editado.");
  }

  const parsed = updateAccountPayableSchema.safeParse({
    description: formData.get("description") || undefined,
    category: formData.get("category") || undefined,
    kind: formData.get("kind") || undefined,
    competence_month: formData.get("competence_month") || undefined,
    due_date: formData.get("due_date") || undefined,
    amount: formData.get("amount") || undefined,
    operation_id: formData.has("operation_id")
      ? formData.get("operation_id") || null
      : undefined,
    notes: formData.has("notes") ? formData.get("notes") || null : undefined,
    status:
      formData.get("status") === "cancelada" ? ("cancelada" as const) : undefined,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const supabase = await createServer();
  const { error } = await supabase
    .from("accounts_payable")
    .update({
      ...(parsed.data.description !== undefined
        ? { description: parsed.data.description }
        : {}),
      ...(parsed.data.category !== undefined
        ? { category: parsed.data.category }
        : {}),
      ...(parsed.data.kind !== undefined ? { kind: parsed.data.kind } : {}),
      ...(parsed.data.competence_month !== undefined
        ? { competence_month: parsed.data.competence_month }
        : {}),
      ...(parsed.data.due_date !== undefined
        ? { due_date: parsed.data.due_date }
        : {}),
      ...(parsed.data.amount !== undefined
        ? { amount: parsed.data.amount }
        : {}),
      ...(parsed.data.operation_id !== undefined
        ? { operation_id: parsed.data.operation_id }
        : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      ...(parsed.data.status !== undefined
        ? { status: parsed.data.status }
        : {}),
    })
    .eq("id", id);
  if (error) return dbErr(error, "updateAccountPayable");

  revalidateFinance();
  return ok({ id });
}

export async function markAccountPayablePaidAction(
  id: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const existing = await getAccountPayable(id);
  if (!existing) return err("Lançamento não encontrado.", "not_found");
  if (existing.status === "cancelada") {
    return err("Lançamento cancelado não pode ser pago.");
  }

  const parsed = markAccountPayablePaidSchema.safeParse({
    paid_at: formData.get("paid_at"),
    paid_amount:
      formData.get("paid_amount") ?? String(existing.amount),
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const supabase = await createServer();
  const { error } = await supabase
    .from("accounts_payable")
    .update({
      status: "paga",
      paid_at: parsed.data.paid_at,
      paid_amount: parsed.data.paid_amount,
    })
    .eq("id", id);
  if (error) return dbErr(error, "markAccountPayablePaid");

  if (existing.liabilityId) {
    try {
      await applyLiabilityBalanceOnPayablePaid(
        existing.liabilityId,
        parsed.data.paid_amount,
        supabase,
      );
    } catch (e) {
      return err(
        e instanceof Error ? e.message : "Falha ao atualizar saldo do passivo.",
      );
    }
  }

  revalidateFinance();
  return ok({ id });
}

export async function undoAccountPayablePaymentAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const existing = await getAccountPayable(id);
  if (!existing) return err("Lançamento não encontrado.", "not_found");
  if (existing.status !== "paga") {
    return err("Só é possível desfazer baixa de lançamento pago.");
  }

  const supabase = await createServer();
  const { error } = await supabase
    .from("accounts_payable")
    .update({
      status: "prevista",
      paid_at: null,
      paid_amount: null,
    })
    .eq("id", id);
  if (error) return dbErr(error, "undoAccountPayablePayment");

  revalidateFinance();
  return ok({ id });
}

export async function deleteAccountPayableAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;
  try {
    const supabase = await createServer();
    await deleteAccountPayable(id, supabase);
    revalidateFinance();
    return ok({ id });
  } catch (e) {
    return err(e instanceof Error ? e.message : "Falha ao excluir.");
  }
}

export async function generateMonthlyPayablesAction(
  formData: FormData,
): Promise<
  ActionResult<{ createdIds: string[]; skipped: { reason: string; key: string }[] }>
> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = generateMonthlyPayablesSchema.safeParse({
    competence_month: formData.get("competence_month"),
    include_das: formData.get("include_das") ?? undefined,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  try {
    const supabase = await createServer();
    const result = await generateMonthlyAccountsPayable(
      parsed.data.competence_month,
      { includeDas: parsed.data.include_das },
      supabase,
    );
    revalidateFinance();
    return ok({
      createdIds: result.createdIds,
      skipped: result.skipped,
    });
  } catch (e) {
    return err(e instanceof Error ? e.message : "Falha ao gerar lançamentos.");
  }
}