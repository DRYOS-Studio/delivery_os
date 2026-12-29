import { createServer } from "@/lib/db/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { financialSettingsForLoader } from "@/lib/db/queries/financial-settings-for-loader";
import { loadActiveOperationIdsForFinance } from "@/lib/db/queries/active-operation-ids-for-finance";
import { getOperationsMonthlyCostsBatch } from "@/lib/db/queries/operation-costs";
import {
  collectOperationIdsForDreCompetence,
  computeDreCompetenceSummary,
  sumDreOverheadAccountsPayable,
  type DreCompetenceSummary,
} from "@/lib/utils/dre-competence";
import {
  competenceMonthFromYm,
  lastDayOfYm,
  spansCompetenceMonth,
} from "@/lib/utils/competence-month";

type Db = SupabaseClient<Database>;

export async function loadDreCompetenceSummary(
  competenceYm: string,
  client?: Db,
): Promise<DreCompetenceSummary> {
  const supabase = client ?? (await createServer());
  const monthStart = competenceMonthFromYm(competenceYm);
  const monthEnd = lastDayOfYm(competenceYm);

  const [
    settings,
    chargesRes,
    activeIds,
    costsRes,
    disbRes,
    payablesRes,
  ] = await Promise.all([
    financialSettingsForLoader(client),
    supabase
      .from("client_charges")
      .select(
        "operation_id, status, competence, amount, discount_amount",
      )
      .neq("status", "cancelada"),
    loadActiveOperationIdsForFinance(supabase),
    supabase
      .from("operation_costs")
      .select("operation_id, started_at, ended_at, voided_at")
      .is("voided_at", null)
      .lte("started_at", monthEnd)
      .or(`ended_at.is.null,ended_at.gte.${monthStart}`),
    supabase
      .from("client_charge_disbursements")
      .select(
        "client_charge:client_charges!inner(operation_id, status, competence)",
      ),
    supabase
      .from("accounts_payable")
      .select(
        "amount, competence_month, status, operation_cost_id, kind",
      )
      .eq("competence_month", monthStart)
      .neq("status", "cancelada"),
  ]);

  if (chargesRes.error) {
    throw new Error(chargesRes.error.message);
  }
  if (costsRes.error) throw new Error(costsRes.error.message);
  if (disbRes.error) throw new Error(disbRes.error.message);
  if (payablesRes.error) throw new Error(payablesRes.error.message);

  const charges = (chargesRes.data ?? []).map((ch) => ({
    operation_id: ch.operation_id,
    status: ch.status,
    competence: ch.competence,
    amount: Number(ch.amount),
    discount_amount: Number(ch.discount_amount ?? 0),
  }));

  const costOperationIdsInMonth = new Set<string>();
  for (const row of costsRes.data ?? []) {
    if (
      spansCompetenceMonth(
        row.started_at,
        row.ended_at,
        monthStart,
        monthEnd,
      )
    ) {
      costOperationIdsInMonth.add(row.operation_id);
    }
  }

  const commissionOperationIdsInMonth = new Set<string>();
  for (const row of disbRes.data ?? []) {
    const charge = Array.isArray(row.client_charge)
      ? row.client_charge[0]
      : row.client_charge;
    if (!charge?.operation_id) continue;
    if (charge.status === "cancelada") continue;
    if (charge.competence.slice(0, 7) !== competenceYm) continue;
    commissionOperationIdsInMonth.add(charge.operation_id);
  }

  const opIds = [
    ...collectOperationIdsForDreCompetence({
      competenceYm,
      activeOperationIds: activeIds,
      charges,
      costOperationIdsInMonth,
      commissionOperationIdsInMonth,
    }),
  ];

  const breakdowns = await getOperationsMonthlyCostsBatch(
    opIds,
    supabase,
    competenceYm,
  );

  const overheadRows = (payablesRes.data ?? []).map((p) => ({
    amount: Number(p.amount),
    competenceMonth: p.competence_month,
    status: p.status,
    operationCostId: p.operation_cost_id,
    kind: p.kind,
  }));
  const overheadAccountsPayable = sumDreOverheadAccountsPayable(
    overheadRows,
    competenceYm,
  );

  return computeDreCompetenceSummary({
    competenceYm,
    charges,
    operationBreakdowns: breakdowns,
    overheadAccountsPayable,
    monthlyProfitGoal: settings.monthlyProfitGoal,
  });
}