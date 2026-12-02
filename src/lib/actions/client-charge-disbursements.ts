"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, dbErr, err, ok } from "@/lib/actions/_types";
import { requireAdminAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import {
  deleteChargeDisbursementSchema,
  markChargeDisbursementPaidSchema,
  upsertClientChargeDisbursementSchema,
} from "@/lib/validators/client-charge-disbursement";

function revalidate(clientId: string) {
  revalidatePath(`/clients/${clientId}/cobrancas`);
  revalidatePath(`/admin/parceiros`);
  // Ficha do parceiro e portal leem o pagamento desta despesa (paid_at).
  revalidatePath("/admin/parceiros/[id]", "page");
  revalidatePath("/admin/parceiros/[id]/previa", "page");
  revalidatePath("/parceiro");
  revalidatePath("/admin/financeiro");
}

export async function createClientChargeDisbursementAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = upsertClientChargeDisbursementSchema.safeParse({
    client_charge_id: formData.get("client_charge_id"),
    client_id: formData.get("client_id"),
    category: formData.get("category"),
    amount: formData.get("amount"),
    description: formData.get("description") ?? undefined,
    referral_partner_id: formData.get("referral_partner_id") ?? undefined,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const data = parsed.data;
  if (data.category === "outros" && data.referral_partner_id) {
    return err("Só despesas de comissão podem ter parceiro vinculado.");
  }
  const supabase = await createServer();
  const { data: charge, error: cErr } = await supabase
    .from("client_charges")
    .select("id, client_id, paid_amount, status")
    .eq("id", data.client_charge_id)
    .maybeSingle();
  if (cErr) return dbErr(cErr, "createClientChargeDisbursement");
  if (!charge || charge.client_id !== data.client_id) {
    return err("Cobrança não encontrada.");
  }
  if (charge.status === "cancelada") {
    return err("Cobrança cancelada não aceita despesas.");
  }
  if (charge.paid_amount === null || charge.paid_amount <= 0) {
    return err("Registre o recebimento antes de lançar despesas.");
  }

  const { data: row, error } = await supabase
    .from("client_charge_disbursements")
    .insert({
      client_charge_id: data.client_charge_id,
      client_id: data.client_id,
      category: data.category,
      amount: data.amount,
      description: data.description ?? null,
      referral_partner_id:
        data.category === "comissao" ? data.referral_partner_id ?? null : null,
    })
    .select("id")
    .single();
  if (error) return dbErr(error, "createClientChargeDisbursement");

  revalidate(data.client_id);
  return ok({ id: row.id });
}

export async function markClientChargeDisbursementPaidAction(
  clientId: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = markChargeDisbursementPaidSchema.safeParse({
    disbursement_id: formData.get("disbursement_id"),
    paid_at: formData.get("paid_at"),
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const supabase = await createServer();
  const { data: existing, error: readErr } = await supabase
    .from("client_charge_disbursements")
    .select("id, client_id, paid_at")
    .eq("id", parsed.data.disbursement_id)
    .maybeSingle();
  if (readErr) return dbErr(readErr, "markClientChargeDisbursementPaid");
  if (!existing || existing.client_id !== clientId) {
    return err("Despesa não encontrada.");
  }
  if (existing.paid_at) {
    return err("Despesa já marcada como paga.");
  }

  const { error } = await supabase
    .from("client_charge_disbursements")
    .update({ paid_at: parsed.data.paid_at })
    .eq("id", parsed.data.disbursement_id);
  if (error) return dbErr(error, "markClientChargeDisbursementPaid");

  revalidate(clientId);
  return ok({ id: parsed.data.disbursement_id });
}

export async function undoClientChargeDisbursementPaidAction(
  clientId: string,
  disbursementId: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = deleteChargeDisbursementSchema.safeParse({
    disbursement_id: disbursementId,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const supabase = await createServer();
  const { data: existing, error: readErr } = await supabase
    .from("client_charge_disbursements")
    .select("id, client_id")
    .eq("id", parsed.data.disbursement_id)
    .maybeSingle();
  if (readErr) return dbErr(readErr, "undoClientChargeDisbursementPaid");
  if (!existing || existing.client_id !== clientId) {
    return err("Despesa não encontrada.");
  }

  const { error } = await supabase
    .from("client_charge_disbursements")
    .update({ paid_at: null })
    .eq("id", parsed.data.disbursement_id);
  if (error) return dbErr(error, "undoClientChargeDisbursementPaid");

  revalidate(clientId);
  return ok({ id: parsed.data.disbursement_id });
}

export async function deleteClientChargeDisbursementAction(
  clientId: string,
  disbursementId: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = deleteChargeDisbursementSchema.safeParse({
    disbursement_id: disbursementId,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const supabase = await createServer();
  const { data: existing, error: readErr } = await supabase
    .from("client_charge_disbursements")
    .select("id, client_id, paid_at")
    .eq("id", parsed.data.disbursement_id)
    .maybeSingle();
  if (readErr) return dbErr(readErr, "deleteClientChargeDisbursement");
  if (!existing || existing.client_id !== clientId) {
    return err("Despesa não encontrada.");
  }
  if (existing.paid_at) {
    return err("Desfaca o pagamento ao parceiro antes de apagar.");
  }

  const { error } = await supabase
    .from("client_charge_disbursements")
    .delete()
    .eq("id", parsed.data.disbursement_id);
  if (error) return dbErr(error, "deleteClientChargeDisbursement");

  revalidate(clientId);
  return ok({ id: parsed.data.disbursement_id });
}