import { getProfile } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";

type SensitiveInsert = Omit<
  Database["public"]["Tables"]["client_sensitive_contacts"]["Insert"],
  "client_id"
>;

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