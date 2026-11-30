import { createServer } from "@/lib/db/client";

export type ClientOperationOption = { id: string; name: string };

export async function listClientOperationOptions(
  clientId: string,
): Promise<ClientOperationOption[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("operations")
    .select("id, name")
    .eq("client_id", clientId)
    .is("archived_at", null)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ id: r.id, name: r.name as string }));
}