import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

type Db = SupabaseClient<Database>;

/** Mesma chave que `activate_partner_commission_rules_v2` (advisory lock no Postgres). */
export async function withPartnerCommissionSyncLock<T>(
  db: Db,
  fn: () => Promise<T>,
): Promise<T> {
  const { data: acquired, error: lockErr } = await db.rpc(
    "partner_commission_try_sync_lock",
  );
  if (lockErr) {
    if (lockErr.code === "42883") {
      return fn();
    }
    throw new Error(`partner_commission_try_sync_lock: ${lockErr.message}`);
  }
  if (acquired !== true) {
    throw new Error(
      "partner_commission_sync_lock: ativação de comissão em andamento; tente novamente.",
    );
  }
  try {
    return await fn();
  } finally {
    await db.rpc("partner_commission_release_sync_lock");
  }
}