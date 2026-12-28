import { createServer } from "@/lib/db/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { getFinancialSettings } from "@/lib/db/queries/financial-settings";
import { getOperationsMonthlyCostsBatch } from "@/lib/db/queries/operation-costs";
import { ACTIVE_STATUSES } from "@/lib/utils/operation-status";
import {
  computeDreCompetenceSummary,
  type DreCompetenceSummary,
} from "@/lib/utils/dre-competence";

type Db = SupabaseClient<Database>;

export async function loadDreCompetenceSummary(
  competenceYm: string,
  client?: Db,
): Promise<DreCompetenceSummary> {
  const supabase = client ?? (await createServer());
  const [settings, chargesRes, opsRes] = await Promise.all([
    getFinancialSettings(supabase),
    supabase
      .from("client_charges")
      .select(
        "operation_id, status, competence, amount, discount_amount",
      )
      .neq("status", "cancelada"),
    supabase
      .from("operations")
      .select("id, client:clients!inner(archived_at)")
      .is("archived_at", null)
      .is("client.archived_at", null)
      .in("status", ACTIVE_STATUSES),
  ]);

  if (chargesRes.error) {
    throw new Error(chargesRes.error.message);
  }
  if (opsRes.error) throw new Error(opsRes.error.message);

  const opIds = (opsRes.data ?? []).map((o) => o.id);
  const breakdowns = await getOperationsMonthlyCostsBatch(
    opIds,
    supabase,
    competenceYm,
  );

  return computeDreCompetenceSummary({
    competenceYm,
    charges: (chargesRes.data ?? []).map((ch) => ({
      operation_id: ch.operation_id,
      status: ch.status,
      competence: ch.competence,
      amount: Number(ch.amount),
      discount_amount: Number(ch.discount_amount ?? 0),
    })),
    operationBreakdowns: breakdowns,
    monthlyProfitGoal: settings.monthlyProfitGoal,
  });
}