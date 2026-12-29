"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, dbErr, err, ok } from "@/lib/actions/_types";
import { requireAdminAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import { isOperationContractGateError } from "@/lib/client-intake/contract-gate";
import { z } from "zod";

const reasonSchema = z
  .string()
  .trim()
  .min(3, "Descreva o motivo em pelo menos 3 caracteres.")
  .max(500, "Máximo 500 caracteres.");

export async function holdClientIntakeScheduleAction(
  clientId: string,
  reason: string,
): Promise<ActionResult<{ id: string }>> {
  const adminResult = await requireAdminAction();
  if (!adminResult.ok) return adminResult;

  const parsed = reasonSchema.safeParse(reason);
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Motivo inválido.", "validation_failed");
  }

  const supabase = await createServer();
  const { error } = await supabase
    .from("clients")
    .update({
      intake_hold_reason: parsed.data,
      intake_held_at: new Date().toISOString(),
    })
    .eq("id", clientId)
    .is("archived_at", null);

  if (error) return dbErr(error, "holdClientIntakeScheduleAction");
  revalidatePath("/clients/registration-invites");
  revalidatePath(`/clients/${clientId}/entrada`);
  return ok({ id: clientId });
}

export async function resumeClientIntakeScheduleAction(
  clientId: string,
): Promise<ActionResult<{ id: string }>> {
  const adminResult = await requireAdminAction();
  if (!adminResult.ok) return adminResult;

  const supabase = await createServer();
  const { error } = await supabase
    .from("clients")
    .update({
      intake_hold_reason: null,
      intake_held_at: null,
    })
    .eq("id", clientId);

  if (error) return dbErr(error, "resumeClientIntakeScheduleAction");
  revalidatePath("/clients/registration-invites");
  revalidatePath(`/clients/${clientId}/entrada`);
  return ok({ id: clientId });
}

const overrideReasonSchema = z
  .string()
  .trim()
  .min(3, "Descreva o motivo em pelo menos 3 caracteres.")
  .max(500, "Máximo 500 caracteres.");

const startDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data de início inválida.");

function dbMessageError(
  error: { message: string },
  context: string,
): ActionResult<never> {
  if (isOperationContractGateError(error.message)) {
    return err(error.message, "operation_blocked");
  }
  return dbErr(error, context);
}

export async function overrideClientContractGateAction(
  clientId: string,
  reason: string,
): Promise<ActionResult<{ clientId: string }>> {
  const adminResult = await requireAdminAction();
  if (!adminResult.ok) return adminResult;

  const parsed = overrideReasonSchema.safeParse(reason);
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Motivo inválido.", "validation_failed");
  }

  const supabase = await createServer();
  const { error } = await supabase
    .from("client_contract_gates")
    .update({ override_reason: parsed.data })
    .eq("client_id", clientId);

  if (error) return dbMessageError(error, "overrideClientContractGateAction");
  revalidatePath("/clients/registration-invites");
  revalidatePath(`/clients/${clientId}/entrada`);
  return ok({ clientId });
}

export async function markClientContractAwaitingSignatureAction(
  contractId: string,
): Promise<ActionResult<{ id: string }>> {
  const adminResult = await requireAdminAction();
  if (!adminResult.ok) return adminResult;

  const supabase = await createServer();
  const { data: row, error: fetchErr } = await supabase
    .from("client_contracts")
    .select("client_id")
    .eq("id", contractId)
    .maybeSingle();
  if (fetchErr) return dbErr(fetchErr, "markClientContractAwaitingSignatureAction.fetch");
  if (!row) return err("Contrato não encontrado.", "not_found");

  const { error } = await supabase
    .from("client_contracts")
    .update({ status: "aguardando_assinatura" })
    .eq("id", contractId);
  if (error) {
    return dbMessageError(error, "markClientContractAwaitingSignatureAction");
  }

  revalidatePath(`/clients/${row.client_id}/entrada`);
  revalidatePath("/clients/registration-invites");
  return ok({ id: contractId });
}

export async function markClientContractSignedAction(
  contractId: string,
  startDate: string,
): Promise<ActionResult<{ id: string }>> {
  const adminResult = await requireAdminAction();
  if (!adminResult.ok) return adminResult;

  const dateParsed = startDateSchema.safeParse(startDate.trim());
  if (!dateParsed.success) {
    return err(dateParsed.error.issues[0]?.message ?? "Data inválida.", "validation_failed");
  }

  const supabase = await createServer();
  const { data: row, error: fetchErr } = await supabase
    .from("client_contracts")
    .select("client_id, start_date")
    .eq("id", contractId)
    .maybeSingle();
  if (fetchErr) return dbErr(fetchErr, "markClientContractSignedAction.fetch");
  if (!row) return err("Contrato não encontrado.", "not_found");

  const { error } = await supabase
    .from("client_contracts")
    .update({
      status: "vigente",
      start_date: dateParsed.data,
    })
    .eq("id", contractId);
  if (error) return dbMessageError(error, "markClientContractSignedAction");

  revalidatePath(`/clients/${row.client_id}/entrada`);
  revalidatePath("/clients/registration-invites");
  revalidatePath(`/clients/${row.client_id}/contratos`);
  return ok({ id: contractId });
}