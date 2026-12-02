import { getProfile } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";

export async function upsertPersonExternalContacts(
  personId: string,
  email: string | null,
  phone: string | null = null,
): Promise<void> {
  const supabase = await createServer();
  const trimmed = email?.trim() ?? "";
  if (!trimmed && !phone?.trim()) {
    const { error } = await supabase
      .from("person_external_contacts")
      .delete()
      .eq("person_id", personId);
    if (error) throw new Error(`upsertPersonExternalContacts.delete: ${error.message}`);
    return;
  }
  const { error } = await supabase.from("person_external_contacts").upsert(
    {
      person_id: personId,
      email: trimmed || null,
      phone: phone?.trim() || null,
    },
    { onConflict: "person_id" },
  );
  if (error) throw new Error(`upsertPersonExternalContacts: ${error.message}`);
}

export async function getPersonExternalContactsMap(
  personIds: string[],
): Promise<Map<string, Database["public"]["Tables"]["person_external_contacts"]["Row"]>> {
  const profile = await getProfile();
  const map = new Map<
    string,
    Database["public"]["Tables"]["person_external_contacts"]["Row"]
  >();
  if (profile?.role !== "admin" || personIds.length === 0) return map;

  const supabase = await createServer();
  const { data, error } = await supabase
    .from("person_external_contacts")
    .select("*")
    .in("person_id", personIds);
  if (error) throw new Error(`getPersonExternalContactsMap: ${error.message}`);
  for (const row of data ?? []) {
    map.set(row.person_id, row);
  }
  return map;
}

export async function getPersonExternalContact(
  personId: string,
): Promise<Database["public"]["Tables"]["person_external_contacts"]["Row"] | null> {
  const map = await getPersonExternalContactsMap([personId]);
  return map.get(personId) ?? null;
}