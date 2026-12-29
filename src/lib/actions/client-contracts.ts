"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, dbErr, err, ok } from "@/lib/actions/_types";
import { requireAdminAction, requireUserAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import {
  assertOperationBelongsToClient,
  repointUnpaidChargesForContract,
} from "@/lib/db/client-contract-operation";
import { sanitizeFilename } from "@/lib/utils/file";
import { clientContractFormSchema } from "@/lib/validators/client-contract";

const BUCKET = "contracts";
const MAX_BYTES = 50 * 1024 * 1024;

function parseContractForm(formData: FormData) {
  return {
    label: ((formData.get("label") as string | null) ?? "").trim(),
    monthly_value: ((formData.get("monthly_value") as string | null) ?? "").trim(),
    implementation_fee: (
      (formData.get("implementation_fee") as string | null) ?? ""
    ).trim(),
    implementation_fee_paid: formData.get("implementation_fee_paid"),
    implementation_fee_date: (
      (formData.get("implementation_fee_date") as string | null) ?? ""
    ).trim(),
    first_billing_date: (
      (formData.get("first_billing_date") as string | null) ?? ""
    ).trim(),
    currency: ((formData.get("currency") as string | null) ?? "BRL").trim(),
    reajuste_notes: ((formData.get("reajuste_notes") as string | null) ?? "").trim(),
    start_date: ((formData.get("start_date") as string | null) ?? "").trim(),
    end_date: ((formData.get("end_date") as string | null) ?? "").trim(),
    payment_day_of_month: (
      (formData.get("payment_day_of_month") as string | null) ?? ""
    ).trim(),
    status: ((formData.get("status") as string | null) ?? "rascunho").trim(),
    notes: ((formData.get("notes") as string | null) ?? "").trim(),
    operation_id: (
      (formData.get("operation_id") as string | null) ?? ""
    ).trim(),
  };
}

function revalidateClientContractPaths(clientId: string) {
  revalidatePath(`/clients/${clientId}`);
  revalidatePath(`/clients/${clientId}/contratos`);
  revalidatePath(`/clients/${clientId}/cobrancas`);
  revalidatePath(`/clients/${clientId}/entrada`);
  revalidatePath("/clients/registration-invites");
}

export async function createClientContractAction(
  clientId: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const fileRaw = formData.get("file");
  const file =
    fileRaw instanceof File && fileRaw.size > 0 ? fileRaw : null;
  if (file && file.size > MAX_BYTES) {
    return err("Arquivo maior que 50MB.", "validation_size_bytes");
  }

  const parsed = clientContractFormSchema.safeParse(parseContractForm(formData));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return err(first?.message ?? "Dados inválidos.", "validation_form");
  }
  const d = parsed.data;

  const supabase = await createServer();

  if (d.operation_id) {
    try {
      await assertOperationBelongsToClient(supabase, d.operation_id, clientId);
    } catch (e) {
      return err(
        e instanceof Error ? e.message : "Operação inválida.",
        "validation_failed",
      );
    }
  }

  let storagePath: string | null = null;
  let filename: string | null = null;
  let mime: string | null = null;
  let sizeBytes = 0;

  if (file) {
    const sanitized = sanitizeFilename(file.name);
    storagePath = `${clientId}/${crypto.randomUUID()}-${sanitized}`;
    mime = file.type || "application/octet-stream";
    filename = file.name;
    sizeBytes = file.size;
    const { error: upErr } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, file, { contentType: mime, upsert: false });
    if (upErr) return dbErr(upErr, "createClientContractAction.storage");
  }

  const { data: row, error: insErr } = await supabase
    .from("client_contracts")
    .insert({
      client_id: clientId,
      label: d.label,
      monthly_value: d.monthly_value,
      implementation_fee: d.implementation_fee,
      implementation_fee_date: d.implementation_fee_date,
      implementation_fee_paid: d.implementation_fee_paid,
      first_billing_date: d.first_billing_date,
      currency: d.currency ?? "BRL",
      reajuste_notes: d.reajuste_notes ?? null,
      start_date: d.start_date ?? null,
      end_date: d.end_date ?? null,
      payment_day_of_month: d.payment_day_of_month,
      status: d.status,
      notes: d.notes ?? null,
      operation_id: d.operation_id ?? null,
      storage_path: storagePath,
      filename,
      mime_type: mime,
      size_bytes: sizeBytes,
      uploaded_by: userResult.data.id,
    })
    .select("id")
    .single();

  if (insErr) {
    if (storagePath) {
      await supabase.storage.from(BUCKET).remove([storagePath]).catch(() => undefined);
    }
    return dbErr(insErr, "createClientContractAction.db");
  }
  if (!row) {
    if (storagePath) {
      await supabase.storage.from(BUCKET).remove([storagePath]).catch(() => undefined);
    }
    return err("Falha ao salvar contrato.", "no_data");
  }

  revalidateClientContractPaths(clientId);
  return ok({ id: row.id });
}

export async function updateClientContractAction(
  clientId: string,
  contractId: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = clientContractFormSchema.safeParse(parseContractForm(formData));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return err(first?.message ?? "Dados inválidos.", "validation_form");
  }
  const d = parsed.data;

  const supabase = await createServer();
  const { data: existing, error: fetchErr } = await supabase
    .from("client_contracts")
    .select("id, client_id, operation_id, storage_path, filename")
    .eq("id", contractId)
    .maybeSingle();
  if (fetchErr) return dbErr(fetchErr, "updateClientContractAction.fetch");
  if (!existing || existing.client_id !== clientId) {
    return err("Contrato não encontrado.", "not_found");
  }

  if (d.operation_id) {
    try {
      await assertOperationBelongsToClient(supabase, d.operation_id, clientId);
    } catch (e) {
      return err(
        e instanceof Error ? e.message : "Operação inválida.",
        "validation_failed",
      );
    }
  }

  const basePatch = {
    label: d.label,
    monthly_value: d.monthly_value,
    implementation_fee: d.implementation_fee,
    implementation_fee_date: d.implementation_fee_date,
    implementation_fee_paid: d.implementation_fee_paid,
    first_billing_date: d.first_billing_date,
    currency: d.currency ?? "BRL",
    reajuste_notes: d.reajuste_notes ?? null,
    start_date: d.start_date ?? null,
    end_date: d.end_date ?? null,
    payment_day_of_month: d.payment_day_of_month,
    status: d.status,
    notes: d.notes ?? null,
    operation_id: d.operation_id,
  };

  const file = formData.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_BYTES) {
      return err("Arquivo maior que 50MB.", "validation_size_bytes");
    }
    const sanitized = sanitizeFilename(file.name);
    const storagePath = `${clientId}/${crypto.randomUUID()}-${sanitized}`;
    const mime = file.type || "application/octet-stream";
    const { error: upErr } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, file, { contentType: mime, upsert: false });
    if (upErr) return dbErr(upErr, "updateClientContractAction.storage");
    const oldPath = existing.storage_path;
  const { error: updErr } = await supabase
      .from("client_contracts")
      .update({
        ...basePatch,
        storage_path: storagePath,
        filename: file.name,
        mime_type: mime,
        size_bytes: file.size,
      })
      .eq("id", contractId);
    if (updErr) {
      await supabase.storage.from(BUCKET).remove([storagePath]).catch(() => undefined);
      return dbErr(updErr, "updateClientContractAction.db");
    }
    if (oldPath) {
      await supabase.storage.from(BUCKET).remove([oldPath]).catch(() => undefined);
    }
    await maybeRepointCharges(supabase, contractId, existing.operation_id, d.operation_id);
    revalidateClientContractPaths(clientId);
    return ok({ id: contractId });
  }

  const { error: updErr } = await supabase
    .from("client_contracts")
    .update(basePatch)
    .eq("id", contractId);
  if (updErr) return dbErr(updErr, "updateClientContractAction.db");

  await maybeRepointCharges(supabase, contractId, existing.operation_id, d.operation_id);
  revalidateClientContractPaths(clientId);
  return ok({ id: contractId });
}

async function maybeRepointCharges(
  supabase: Awaited<ReturnType<typeof createServer>>,
  contractId: string,
  previousOpId: string | null,
  nextOpId: string | null | undefined,
) {
  if (nextOpId === undefined) return;
  const normalized = nextOpId ?? null;
  if (normalized === previousOpId) return;
  await repointUnpaidChargesForContract(supabase, contractId, normalized);
}

export async function deleteClientContractAction(
  contractId: string,
  clientId: string,
): Promise<ActionResult<{ id: string }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = await createServer();
  const { data: row, error: fetchErr } = await supabase
    .from("client_contracts")
    .select("storage_path, client_id")
    .eq("id", contractId)
    .maybeSingle();
  if (fetchErr) return dbErr(fetchErr, "deleteClientContractAction.fetch");
  if (!row || row.client_id !== clientId) {
    return err("Contrato não encontrado.", "not_found");
  }

  const { error: delErr } = await supabase
    .from("client_contracts")
    .delete()
    .eq("id", contractId);
  if (delErr) return dbErr(delErr, "deleteClientContractAction.db");

  if (row.storage_path) {
    await supabase.storage.from(BUCKET).remove([row.storage_path]).catch(() => undefined);
  }
  revalidateClientContractPaths(clientId);
  return ok({ id: contractId });
}
