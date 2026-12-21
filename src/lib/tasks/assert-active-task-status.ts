import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

/** Retorna mensagem de erro ou null se a chave existe e está ativa no catálogo. */
export async function assertActiveTaskStatusKey(
  supabase: SupabaseClient<Database>,
  key: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("task_status_catalog")
    .select("key, is_active")
    .eq("key", key)
    .maybeSingle();
  if (error) return error.message;
  if (!data) return "Status de tarefa desconhecido.";
  if (!data.is_active) return "Este status está desativado.";
  return null;
}