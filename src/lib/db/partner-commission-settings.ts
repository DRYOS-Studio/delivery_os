import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PARTNER_COMMISSION_SETTINGS_KEY,
  type PartnerCommissionRulesSettings,
} from "@/lib/utils/partner-commission-rules";

type Db = SupabaseClient<Database>;

export async function loadPartnerCommissionRulesV2Activated(
  supabase: Db,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("delivery_system_settings")
    .select("value")
    .eq("key", PARTNER_COMMISSION_SETTINGS_KEY)
    .maybeSingle();
  if (error) {
    if (error.code === "42P01") return false;
    throw new Error(`loadPartnerCommissionRulesV2Activated: ${error.message}`);
  }
  if (!data?.value || typeof data.value !== "object") return false;
  const v = data.value as PartnerCommissionRulesSettings;
  return Boolean(v.activated_at);
}