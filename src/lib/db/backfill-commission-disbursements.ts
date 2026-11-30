import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { createServer } from "@/lib/db/client";
import { syncCommissionDisbursementsForCharge } from "@/lib/db/sync-commission-disbursements";

export type BackfillCommissionDisbursementsResult = {
  chargesScanned: number;
  chargesSynced: number;
  errors: { chargeId: string; message: string }[];
};

type Db = SupabaseClient<Database>;

/**
 * Idempotente: reusa syncCommissionDisbursementsForCharge por cobrança paga.
 * Rodar **após** merge + custos de comissão com parceiro — não é migration automática.
 */
export async function backfillCommissionDisbursementsForPaidCharges(
  supabase?: Db,
  options?: { clientId?: string; limit?: number },
): Promise<BackfillCommissionDisbursementsResult> {
  const db = supabase ?? (await createServer());
  let query = db
    .from("client_charges")
    .select("id")
    .gt("paid_amount", 0)
    .not("paid_at", "is", null)
    .neq("status", "cancelada")
    .not("operation_id", "is", null)
    .order("paid_at", { ascending: true });

  if (options?.clientId) {
    query = query.eq("client_id", options.clientId);
  }
  if (options?.limit && options.limit > 0) {
    query = query.limit(options.limit);
  }

  const { data, error } = await query;
  if (error) throw new Error(`backfill.list: ${error.message}`);

  const ids = (data ?? []).map((r) => r.id as string);
  const result: BackfillCommissionDisbursementsResult = {
    chargesScanned: ids.length,
    chargesSynced: 0,
    errors: [],
  };

  for (const chargeId of ids) {
    try {
      await syncCommissionDisbursementsForCharge(chargeId, db);
      result.chargesSynced += 1;
    } catch (e) {
      result.errors.push({
        chargeId,
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return result;
}