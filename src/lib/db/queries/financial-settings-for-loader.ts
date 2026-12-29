import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getFinancialSettings,
  getFinancialSettingsWithClient,
  type FinancialSettingsRow,
} from "@/lib/db/queries/financial-settings";

/** Caixa/DRE: client explícito (MCP) vs cache por cookies na RSC. */
export async function financialSettingsForLoader(
  supabaseClient?: SupabaseClient<Database>,
): Promise<FinancialSettingsRow> {
  if (supabaseClient !== undefined) {
    return getFinancialSettingsWithClient(supabaseClient);
  }
  return getFinancialSettings();
}