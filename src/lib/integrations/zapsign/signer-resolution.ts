import type { SupabaseClient } from "@supabase/supabase-js";
import { DRYOS_SIGNER_PERSON_NAME } from "@/lib/integrations/zapsign/config";
import type { Database } from "@/lib/db/types";

type Db = SupabaseClient<Database>;

export type ResolvedSigners = {
  clientName: string;
  clientEmail: string;
  dryosName: string;
  dryosEmail: string;
};

export async function resolveContractSigners(
  supabase: Db,
  clientId: string,
): Promise<{ ok: true; signers: ResolvedSigners } | { ok: false; error: string }> {
  const [{ data: client }, { data: sensitive }, { data: dryosPerson }] = await Promise.all([
    supabase
      .from("clients")
      .select("legal_representative_name")
      .eq("id", clientId)
      .maybeSingle(),
    supabase
      .from("client_sensitive_contacts")
      .select("legal_representative_email")
      .eq("client_id", clientId)
      .maybeSingle(),
    supabase
      .from("persons")
      .select("name, email")
      .eq("kind", "internal")
      .eq("name", DRYOS_SIGNER_PERSON_NAME)
      .maybeSingle(),
  ]);

  const clientName = client?.legal_representative_name?.trim() ?? "";
  const clientEmail = sensitive?.legal_representative_email?.trim() ?? "";
  if (!clientName) {
    return { ok: false, error: "Preencha o nome do representante legal do cliente." };
  }
  if (!clientEmail) {
    return { ok: false, error: "Preencha o e-mail do representante legal (cadastro sensível)." };
  }

  const dryosName = dryosPerson?.name?.trim() || DRYOS_SIGNER_PERSON_NAME;
  const dryosEmail = dryosPerson?.email?.trim() ?? "";
  if (!dryosEmail) {
    return { ok: false, error: "Cadastre o e-mail do signatário Dryos (pessoa interna Rafael)." };
  }

  return {
    ok: true,
    signers: { clientName, clientEmail, dryosName, dryosEmail },
  };
}