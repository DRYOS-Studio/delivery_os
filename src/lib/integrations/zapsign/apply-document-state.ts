import type { SupabaseClient } from "@supabase/supabase-js";
import {
  downloadSignedContractPdf,
  ZAPSIGN_CONTRACTS_BUCKET,
} from "@/lib/integrations/zapsign/download-signed-file";
import { ensureJonConferenceTaskForSignedContract } from "@/lib/integrations/zapsign/conference-task";
import type { ZapsignDocumentApi } from "@/lib/integrations/zapsign/types";
import type { Database } from "@/lib/db/types";

type Db = SupabaseClient<Database>;

type ContractRow = {
  id: string;
  client_id: string;
  status: Database["public"]["Enums"]["client_contract_status"];
  storage_path: string | null;
  filename: string | null;
  signature_status: string | null;
};

function normalizedDocStatus(doc: ZapsignDocumentApi): string {
  return (doc.status ?? "").toLowerCase();
}

function mapSignerStatus(raw: string): string {
  const s = raw.toLowerCase();
  if (s === "signed") return "signed";
  if (s === "link-opened") return "link-opened";
  return "new";
}

export async function syncSignersFromDocument(
  supabase: Db,
  contractId: string,
  doc: ZapsignDocumentApi,
): Promise<void> {
  for (const s of doc.signers ?? []) {
    await supabase
      .from("client_contract_signers")
      .update({
        status: mapSignerStatus(s.status),
        signed_at: s.signed_at ?? null,
      })
      .eq("contract_id", contractId)
      .eq("zapsign_signer_token", s.token);
  }
}

function inferSignatureStatus(doc: ZapsignDocumentApi): string {
  const status = normalizedDocStatus(doc);
  if (doc.deleted) return "deleted";
  if (status === "recusado" || status === "rejected") return "refused";
  if (status === "signed") return "signed";
  const signedCount = (doc.signers ?? []).filter((s) => s.status === "signed").length;
  if (signedCount > 0 && signedCount < (doc.signers?.length ?? 0)) return "partially_signed";
  return "pending";
}

function isTerminalCommercialStatus(
  status: Database["public"]["Enums"]["client_contract_status"],
): boolean {
  return status === "vigente" || status === "encerrada";
}

export async function applyZapsignDocumentToContract(
  supabase: Db,
  contract: ContractRow,
  doc: ZapsignDocumentApi,
  eventType: string | undefined,
): Promise<{ httpStatus: 200 }> {
  const now = new Date().toISOString();
  const patchChecked = { signature_last_checked_at: now };

  if (contract.status === "encerrada") {
    await supabase
      .from("client_contracts")
      .update(patchChecked)
      .eq("id", contract.id);
    return { httpStatus: 200 };
  }

  await syncSignersFromDocument(supabase, contract.id, doc);

  if (contract.status === "vigente") {
    if (doc.deleted) {
      await supabase
        .from("client_contracts")
        .update({
          ...patchChecked,
          signature_status: "deleted",
          signature_error: "Documento removido na ZapSign após assinatura.",
        })
        .eq("id", contract.id);
    }
    return { httpStatus: 200 };
  }

  const pendingFile = contract.signature_status === "signed_pending_file";

  if (eventType === "doc_expired" && !pendingFile) {
    const apiStatus = normalizedDocStatus(doc);
    if (!doc.deleted && apiStatus !== "signed") {
      await supabase
        .from("client_contracts")
        .update({
          ...patchChecked,
          status: "rascunho",
          signature_status: "expired",
          signature_error: "Prazo de assinatura expirou.",
          zapsign_doc_token: null,
        })
        .eq("id", contract.id);
      return { httpStatus: 200 };
    }
  }

  const sigStatus = inferSignatureStatus(doc);

  if (!pendingFile && sigStatus === "deleted") {
    await supabase
      .from("client_contracts")
      .update({
        ...patchChecked,
        status: "rascunho",
        signature_status: "deleted",
        signature_error: "Documento excluído na ZapSign.",
        zapsign_doc_token: null,
      })
      .eq("id", contract.id);
    return { httpStatus: 200 };
  }

  if (!pendingFile && sigStatus === "refused") {
    const reason = doc.rejected_reason?.trim() || "Assinatura recusada ou cancelada.";
    await supabase
      .from("client_contracts")
      .update({
        ...patchChecked,
        status: "rascunho",
        signature_status:
          eventType === "doc_deleted" ? "deleted" : reason.toLowerCase().includes("cancel")
            ? "cancelled"
            : "refused",
        signature_error: reason,
        zapsign_doc_token: null,
      })
      .eq("id", contract.id);
    return { httpStatus: 200 };
  }

  if (sigStatus === "pending" || sigStatus === "partially_signed") {
    if (!isTerminalCommercialStatus(contract.status)) {
      await supabase
        .from("client_contracts")
        .update({
          ...patchChecked,
          status: "aguardando_assinatura",
          signature_status: sigStatus,
          signature_error: null,
        })
        .eq("id", contract.id);
    }
    return { httpStatus: 200 };
  }

  if (sigStatus !== "signed" || doc.deleted) {
    return { httpStatus: 200 };
  }

  const { data: client } = await supabase
    .from("clients")
    .select("name")
    .eq("id", contract.client_id)
    .maybeSingle();

  const upload = async (path: string, bytes: Uint8Array) => {
    return supabase.storage.from(ZAPSIGN_CONTRACTS_BUCKET).upload(path, bytes, {
      contentType: "application/pdf",
      upsert: true,
    });
  };

  const dl = await downloadSignedContractPdf(
    doc.token,
    contract.client_id,
    contract.id,
    doc.signed_file,
    upload,
  );

  if (!dl.ok) {
    await supabase
      .from("client_contracts")
      .update({
        ...patchChecked,
        signature_status: "signed_pending_file",
        signature_error: dl.error,
      })
      .eq("id", contract.id);
    return { httpStatus: 200 };
  }

  const originalPath = contract.storage_path;
  const { error: vigenteErr } = await supabase
    .from("client_contracts")
    .update({
      ...patchChecked,
      status: "vigente",
      signature_status: "signed",
      signature_completed_at: now,
      signature_error: null,
      signed_file_sha256: dl.sha256,
      original_storage_path: originalPath,
      storage_path: dl.storagePath,
      filename: contract.filename
        ? contract.filename.replace(/\.pdf$/i, "") + "-assinado.pdf"
        : "contrato-assinado.pdf",
      mime_type: "application/pdf",
      size_bytes: dl.sizeBytes,
    })
    .eq("id", contract.id);

  if (!vigenteErr) {
    await ensureJonConferenceTaskForSignedContract(supabase, {
      clientId: contract.client_id,
      clientLabel: client?.name ?? "Cliente",
      contractId: contract.id,
    });
  }

  return { httpStatus: 200 };
}

export async function retrySignedFileDownload(
  supabase: Db,
  contractId: string,
): Promise<{ ok: boolean; error?: string }> {
  const { data: contract } = await supabase
    .from("client_contracts")
    .select(
      "id, client_id, status, storage_path, filename, zapsign_doc_token, signature_status",
    )
    .eq("id", contractId)
    .maybeSingle();
  if (!contract?.zapsign_doc_token) {
    return { ok: false, error: "Contrato sem documento ZapSign." };
  }

  const { zapsignGetDocument } = await import("@/lib/integrations/zapsign/client");
  const doc = await zapsignGetDocument(contract.zapsign_doc_token);
  const row: ContractRow = {
    id: contract.id,
    client_id: contract.client_id,
    status: contract.status,
    storage_path: contract.storage_path,
    filename: contract.filename,
    signature_status: contract.signature_status,
  };
  if (contract.status === "vigente" && contract.signature_status === "signed") {
    return { ok: true };
  }
  await applyZapsignDocumentToContract(supabase, row, doc, undefined);
  return { ok: true };
}