import { getProfile } from "@/lib/auth/server";
import type { ClientSensitivePatch } from "@/lib/db/client-payload";
import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";

type SensitiveInsert = Omit<
  Database["public"]["Tables"]["client_sensitive_contacts"]["Insert"],
  "client_id"
>;

const SENSITIVE_NULLS = (): SensitiveInsert => ({
  cnpj: null,
  cpf: null,
  inscricao_estadual: null,
  formal_email: null,
  primary_contact_name: null,
  primary_contact_email: null,
  primary_contact_phone: null,
  focal_point_name: null,
  focal_point_email: null,
  focal_point_phone: null,
  financial_contact_name: null,
  financial_contact_email: null,
  financial_contact_phone: null,
  legal_representative_cpf: null,
  legal_representative_email: null,
  address_street: null,
  address_number: null,
  address_complement: null,
  address_district: null,
  address_city: null,
  address_state: null,
  address_zip: null,
});

export async function getClientSensitiveContacts(
  clientId: string,
): Promise<Database["public"]["Tables"]["client_sensitive_contacts"]["Row"] | null> {
  const profile = await getProfile();
  if (profile?.role !== "admin") return null;

  const supabase = await createServer();
  const { data, error } = await supabase
    .from("client_sensitive_contacts")
    .select("*")
    .eq("client_id", clientId)
    .maybeSingle();
  if (error) throw new Error(`getClientSensitiveContacts: ${error.message}`);
  return data;
}

export async function upsertClientSensitiveContacts(
  clientId: string,
  payload: SensitiveInsert,
): Promise<void> {
  const supabase = await createServer();
  const { error } = await supabase
    .from("client_sensitive_contacts")
    .upsert({ client_id: clientId, ...payload }, { onConflict: "client_id" });
  if (error) throw new Error(`upsertClientSensitiveContacts: ${error.message}`);
}

/** Upsert com merge no cadastro existente — patch omite campos que o formulário não enviou. */
export async function mergeClientSensitiveContacts(
  clientId: string,
  patch: ClientSensitivePatch,
): Promise<void> {
  if (Object.keys(patch).length === 0) return;
  const supabase = await createServer();
  const { data: existing, error: loadErr } = await supabase
    .from("client_sensitive_contacts")
    .select("*")
    .eq("client_id", clientId)
    .maybeSingle();
  if (loadErr) throw new Error(`mergeClientSensitiveContacts: ${loadErr.message}`);
  const base = existing
    ? (() => {
        const { client_id: _c, created_at: _a, updated_at: _u, ...rest } = existing;
        void _c;
        void _a;
        void _u;
        return rest as SensitiveInsert;
      })()
    : SENSITIVE_NULLS();
  await upsertClientSensitiveContacts(clientId, { ...base, ...patch });
}