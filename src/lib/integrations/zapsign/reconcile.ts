import type { SupabaseClient } from "@supabase/supabase-js";
import { zapsignGetDocument } from "@/lib/integrations/zapsign/client";
import { applyZapsignDocumentToContract } from "@/lib/integrations/zapsign/apply-document-state";
import type { Database } from "@/lib/db/types";

type Db = SupabaseClient<Database>;

export async function reconcileZapsignContracts(supabase: Db): Promise<{
  checked: number;
  errors: number;
}> {
  const cutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const { data: active, error: e1 } = await supabase
    .from("client_contracts")
    .select(
      "id, client_id, status, storage_path, filename, signature_status, zapsign_doc_token, signature_last_checked_at, signature_sent_at",
    )
    .not("zapsign_doc_token", "is", null)
    .in("status", ["aguardando_assinatura"])
    .limit(50);
  const { data: pendingFile, error: e2 } = await supabase
    .from("client_contracts")
    .select(
      "id, client_id, status, storage_path, filename, signature_status, zapsign_doc_token, signature_last_checked_at, signature_sent_at",
    )
    .eq("signature_status", "signed_pending_file")
    .not("zapsign_doc_token", "is", null)
    .limit(50);
  const { data: stale, error: e3 } = await supabase
    .from("client_contracts")
    .select(
      "id, client_id, status, storage_path, filename, signature_status, zapsign_doc_token, signature_last_checked_at, signature_sent_at",
    )
    .not("zapsign_doc_token", "is", null)
    .eq("status", "aguardando_assinatura")
    .lt("signature_sent_at", cutoff)
    .limit(50);
  const error = e1 ?? e2 ?? e3;
  const byId = new Map<string, (typeof active extends (infer T)[] | null ? T : never)>();
  for (const row of [...(active ?? []), ...(pendingFile ?? []), ...(stale ?? [])]) {
    byId.set(row.id, row);
  }
  const rows = [...byId.values()];
  if (error || rows.length === 0) {
    return { checked: 0, errors: error ? 1 : 0 };
  }

  let checked = 0;
  let errors = 0;
  for (const contract of rows) {
    if (!contract.zapsign_doc_token) continue;
    try {
      const doc = await zapsignGetDocument(contract.zapsign_doc_token);
      await applyZapsignDocumentToContract(supabase, contract, doc, undefined);
      checked += 1;
    } catch {
      errors += 1;
    }
  }
  return { checked, errors };
}

export async function verifyContractZapsignStatus(
  supabase: Db,
  contractId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: contract } = await supabase
    .from("client_contracts")
    .select(
      "id, client_id, status, storage_path, filename, signature_status, zapsign_doc_token",
    )
    .eq("id", contractId)
    .maybeSingle();
  if (!contract) return { ok: false, error: "Contrato não encontrado." };
  if (!contract.zapsign_doc_token) {
    return { ok: false, error: "Contrato não foi enviado à ZapSign." };
  }
  try {
    const doc = await zapsignGetDocument(contract.zapsign_doc_token);
    await applyZapsignDocumentToContract(supabase, contract, doc, undefined);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Falha ao consultar ZapSign.",
    };
  }
}