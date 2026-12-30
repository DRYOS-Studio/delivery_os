import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LEGACY_PARTNER_COMMISSION_REFERENCE_TAX_PCT,
  PARTNER_COMMISSION_SETTINGS_KEY,
  type PartnerCommissionRulesContext,
  type PartnerCommissionRulesSettings,
} from "@/lib/utils/partner-commission-rules";
import { DEFAULT_PARTNER_COMMISSION_REFERENCE_TAX_PCT } from "@/lib/utils/partner-commission-reference-tax";

type Db = SupabaseClient<Database>;

function parseReferenceTaxFromSettings(
  value: PartnerCommissionRulesSettings | null,
  activated: boolean,
): number {
  if (!activated) return LEGACY_PARTNER_COMMISSION_REFERENCE_TAX_PCT;
  const raw = value?.reference_tax_pct;
  if (raw === null || raw === undefined) {
    return DEFAULT_PARTNER_COMMISSION_REFERENCE_TAX_PCT;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 100) {
    return DEFAULT_PARTNER_COMMISSION_REFERENCE_TAX_PCT;
  }
  return n;
}

export async function loadPartnerCommissionRulesContext(
  supabase: Db,
): Promise<PartnerCommissionRulesContext> {
  const { data, error } = await supabase
    .from("delivery_system_settings")
    .select("value")
    .eq("key", PARTNER_COMMISSION_SETTINGS_KEY)
    .maybeSingle();
  if (error) {
    if (error.code === "42P01") {
      return {
        rulesV2Activated: false,
        referenceTaxPct: LEGACY_PARTNER_COMMISSION_REFERENCE_TAX_PCT,
      };
    }
    throw new Error(`loadPartnerCommissionRulesContext: ${error.message}`);
  }
  if (!data?.value || typeof data.value !== "object") {
    return {
      rulesV2Activated: false,
      referenceTaxPct: LEGACY_PARTNER_COMMISSION_REFERENCE_TAX_PCT,
    };
  }
  const v = data.value as PartnerCommissionRulesSettings;
  const rulesV2Activated = Boolean(v.activated_at);
  return {
    rulesV2Activated,
    referenceTaxPct: parseReferenceTaxFromSettings(v, rulesV2Activated),
  };
}

export async function loadPartnerCommissionRulesV2Activated(
  supabase: Db,
): Promise<boolean> {
  const ctx = await loadPartnerCommissionRulesContext(supabase);
  return ctx.rulesV2Activated;
}