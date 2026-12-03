import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types";

/**
 * Cliente do navegador (sessão do usuário, RLS). Módulo separado de `client.ts`, que importa
 * `next/headers` e quebra o build quando entra num Client Component.
 */
export function createBrowserSupabase(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase public env vars");
  return createBrowserClient<Database>(url, key);
}
