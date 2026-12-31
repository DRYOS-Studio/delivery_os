import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getZapsignRuntimeEnv,
  ZAPSIGN_MAX_PDF_BYTES,
  zapsignSignDeadlineIso,
  zapsignSignerEmailsDisabled,
} from "@/lib/integrations/zapsign/config";
import {
  zapsignCreateDocument,
  ZapsignApiError,
} from "@/lib/integrations/zapsign/client";
import { resolveContractSigners } from "@/lib/integrations/zapsign/signer-resolution";
import { matchSignerRole } from "@/lib/integrations/zapsign/signer-role";
import type { Database } from "@/lib/db/types";

type Db = SupabaseClient<Database>;

const BUCKET = "contracts";

const ACTIVE_SEND_SIGNATURE_STATUSES = ["sending", "pending", "partially_signed"] as const;

async function persistDocTokenError(
  supabase: Db,
  contractId: string,
  token: string,
  env: ReturnType<typeof getZapsignRuntimeEnv>,
  message: string,
): Promise<void> {
  await supabase
    .from("client_contracts")
    .update({
      zapsign_doc_token: token,
      zapsign_env: env,
      signature_status: "error",
      signature_error: message,
    })
    .eq("id", contractId);
}

export async function sendClientContractToZapsign(
  supabase: Db,
  contractId: string,
): Promise<{ ok: true } | { ok: false; error: string; code?: string }> {
  const { data: contract, error: fetchErr } = await supabase
    .from("client_contracts")
    .select(
      "id, client_id, status, start_date, storage_path, size_bytes, zapsign_doc_token, signature_status",
    )
    .eq("id", contractId)
    .maybeSingle();
  if (fetchErr) return { ok: false, error: fetchErr.message, code: "db_error" };
  if (!contract) return { ok: false, error: "Contrato não encontrado.", code: "not_found" };
  if (contract.status !== "rascunho") {
    return { ok: false, error: "Só é possível enviar contrato em rascunho.", code: "state_conflict" };
  }
  if (
    contract.signature_status &&
    (ACTIVE_SEND_SIGNATURE_STATUSES as readonly string[]).includes(contract.signature_status)
  ) {
    return { ok: false, error: "Contrato já enviado para assinatura.", code: "state_conflict" };
  }
  if (!contract.storage_path) {
    return { ok: false, error: "Anexe o PDF do contrato antes do envio.", code: "validation_failed" };
  }
  if (!contract.start_date) {
    return { ok: false, error: "Preencha a data de início da vigência antes do envio.", code: "validation_failed" };
  }
  const size = contract.size_bytes ?? 0;
  if (size > ZAPSIGN_MAX_PDF_BYTES) {
    return { ok: false, error: "PDF acima de 10 MB para ZapSign. Reduza o arquivo.", code: "validation_size_bytes" };
  }

  const signersResult = await resolveContractSigners(supabase, contract.client_id);
  if (!signersResult.ok) {
    return { ok: false, error: signersResult.error, code: "validation_failed" };
  }

  const { data: file, error: dlErr } = await supabase.storage
    .from(BUCKET)
    .download(contract.storage_path);
  if (dlErr || !file) {
    return { ok: false, error: "Não foi possível ler o PDF do contrato.", code: "storage_error" };
  }
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf.byteLength > ZAPSIGN_MAX_PDF_BYTES) {
    return { ok: false, error: "PDF acima de 10 MB para ZapSign.", code: "validation_size_bytes" };
  }
  const base64Pdf = Buffer.from(buf).toString("base64");

  const sentAt = new Date().toISOString();
  const dateLimit = zapsignSignDeadlineIso(new Date(sentAt));

  const { data: claimed, error: claimErr } = await supabase
    .from("client_contracts")
    .update({ signature_status: "sending", signature_error: null })
    .eq("id", contractId)
    .eq("status", "rascunho")
    .or(
      `signature_status.is.null,signature_status.not.in.(${ACTIVE_SEND_SIGNATURE_STATUSES.join(",")})`,
    )
    .select("id")
    .maybeSingle();

  if (claimErr) return { ok: false, error: claimErr.message, code: "db_error" };
  if (!claimed) {
    return { ok: false, error: "Contrato já enviado para assinatura.", code: "state_conflict" };
  }

  const env = getZapsignRuntimeEnv();
  const externalId = `${contract.client_id}:${contract.id}`;

  let docToken: string | undefined;

  try {
    const doc = await zapsignCreateDocument({
      externalId,
      base64Pdf,
      dateLimitToSign: dateLimit,
      metadata: [
        { key: "client_id", value: contract.client_id },
        { key: "contract_id", value: contract.id },
      ],
      clientSigner: {
        name: signersResult.signers.clientName,
        email: signersResult.signers.clientEmail,
        orderGroup: 1,
      },
      dryosSigner: {
        name: signersResult.signers.dryosName,
        email: signersResult.signers.dryosEmail,
        orderGroup: 2,
      },
      disableSignerEmails: zapsignSignerEmailsDisabled(),
      allowRefuseSignature: true,
    });
    docToken = doc.token;

    await supabase.from("client_contract_signers").delete().eq("contract_id", contractId);

    const signerRows = (doc.signers ?? []).map((s) => ({
      contract_id: contractId,
      zapsign_signer_token: s.token,
      role: matchSignerRole(s, signersResult.signers),
      name: s.name ?? signersResult.signers.clientName,
      email: s.email ?? null,
      sign_url: s.sign_url,
      status: s.status ?? "new",
      order_group: s.order_group ?? null,
    }));

    if (signerRows.length) {
      const { error: insSignersErr } = await supabase
        .from("client_contract_signers")
        .insert(signerRows);
      if (insSignersErr) {
        await persistDocTokenError(supabase, contractId, doc.token, env, insSignersErr.message);
        return { ok: false, error: insSignersErr.message, code: "db_error" };
      }
    }

    const { data: finalized, error: updErr } = await supabase
      .from("client_contracts")
      .update({
        status: "aguardando_assinatura",
        zapsign_doc_token: doc.token,
        zapsign_env: env,
        signature_status: "pending",
        signature_sent_at: sentAt,
        signature_last_checked_at: sentAt,
        signature_error: null,
      })
      .eq("id", contractId)
      .eq("signature_status", "sending")
      .select("id")
      .maybeSingle();

    if (updErr || !finalized) {
      const msg = updErr?.message ?? "Falha ao finalizar envio após criar documento na ZapSign.";
      await persistDocTokenError(supabase, contractId, doc.token, env, msg);
      return { ok: false, error: msg, code: "db_error" };
    }

    return { ok: true };
  } catch (e) {
    const message =
      e instanceof ZapsignApiError ? e.message : e instanceof Error ? e.message : "Falha no envio.";
    if (docToken) {
      await persistDocTokenError(supabase, contractId, docToken, env, message);
    } else {
      await supabase
        .from("client_contracts")
        .update({
          signature_status: "error",
          signature_error: message,
        })
        .eq("id", contractId)
        .eq("signature_status", "sending");
    }
    return { ok: false, error: message, code: "zapsign_error" };
  }
}