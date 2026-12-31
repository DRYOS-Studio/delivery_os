"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, err, ok } from "@/lib/actions/_types";
import { requireAdminAction } from "@/lib/auth/server";
import { createAdmin } from "@/lib/db/client";
import { retrySignedFileDownload } from "@/lib/integrations/zapsign/apply-document-state";
import {
  reconcileZapsignContracts,
  verifyContractZapsignStatus,
} from "@/lib/integrations/zapsign/reconcile";
import { sendClientContractToZapsign } from "@/lib/integrations/zapsign/send-contract";
import { zapsignRefuseDocument } from "@/lib/integrations/zapsign/client";

function revalidateContract(clientId: string) {
  revalidatePath(`/clients/${clientId}/contratos`);
  revalidatePath(`/clients/${clientId}/entrada`);
  revalidatePath("/clients/registration-invites");
}

export async function sendClientContractForSignatureAction(
  contractId: string,
  clientId: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = createAdmin();
  const result = await sendClientContractToZapsign(supabase, contractId);
  if (!result.ok) return err(result.error, result.code);

  revalidateContract(clientId);
  return ok({ id: contractId });
}

export async function verifyClientContractSignatureAction(
  contractId: string,
  clientId: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = createAdmin();
  const result = await verifyContractZapsignStatus(supabase, contractId);
  if (!result.ok) return err(result.error, "zapsign_error");

  revalidateContract(clientId);
  return ok({ id: contractId });
}

export async function fetchSignedContractFileAction(
  contractId: string,
  clientId: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = createAdmin();
  const result = await retrySignedFileDownload(supabase, contractId);
  if (!result.ok) return err(result.error ?? "Falha ao buscar arquivo.", "zapsign_error");

  revalidateContract(clientId);
  return ok({ id: contractId });
}

export async function cancelClientContractSignatureAction(
  contractId: string,
  clientId: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = createAdmin();
  const { data: contract } = await supabase
    .from("client_contracts")
    .select("zapsign_doc_token, status")
    .eq("id", contractId)
    .maybeSingle();
  if (!contract?.zapsign_doc_token) {
    return err("Contrato sem assinatura ZapSign ativa.", "not_found");
  }
  if (contract.status === "vigente") {
    return err("Contrato já vigente.", "state_conflict");
  }

  try {
    await zapsignRefuseDocument(contract.zapsign_doc_token);
    await verifyContractZapsignStatus(supabase, contractId);
  } catch (e) {
    return err(e instanceof Error ? e.message : "Falha ao cancelar.", "zapsign_error");
  }

  revalidateContract(clientId);
  return ok({ id: contractId });
}

export async function resendClientContractForSignatureAction(
  contractId: string,
  clientId: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = createAdmin();
  const { data: contract } = await supabase
    .from("client_contracts")
    .select("status, signature_status")
    .eq("id", contractId)
    .maybeSingle();
  if (!contract) return err("Contrato não encontrado.", "not_found");
  if (contract.status !== "rascunho") {
    return err("Volte o contrato para rascunho antes de reenviar.", "state_conflict");
  }
  if (contract.signature_status === "sending") {
    return err("Envio em andamento. Aguarde ou use Verificar status.", "state_conflict");
  }

  if (contract.signature_status !== "sending") {
    await supabase
      .from("client_contracts")
      .update({
        zapsign_doc_token: null,
        zapsign_env: null,
        signature_status: "not_sent",
        signature_sent_at: null,
        signature_error: null,
      })
      .eq("id", contractId);
  }

  const send = await sendClientContractToZapsign(supabase, contractId);
  if (!send.ok) return err(send.error, send.code);

  revalidateContract(clientId);
  return ok({ id: contractId });
}

export async function reconcileZapsignContractsAction(): Promise<
  ActionResult<{ checked: number; errors: number }>
> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;
  const supabase = createAdmin();
  const result = await reconcileZapsignContracts(supabase);
  return ok(result);
}