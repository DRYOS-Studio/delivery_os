import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
export type ClientWebProfileRow =
  Database["public"]["Tables"]["client_web_profiles"]["Row"];

const SELECT =
  "id, client_id, kind, url, label, sort_order, archived_at, created_at, updated_at";

export async function listClientWebProfiles(
  clientId: string,
): Promise<ClientWebProfileRow[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("client_web_profiles")
    .select(SELECT)
    .eq("client_id", clientId)
    .is("archived_at", null)
    .order("kind", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(`listClientWebProfiles: ${error.message}`);
  return data ?? [];
}