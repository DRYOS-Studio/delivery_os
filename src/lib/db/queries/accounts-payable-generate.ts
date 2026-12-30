import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import {
  accountPayableCategoryFromOperationCost,
  formatDasDescription,
} from "@/lib/db/queries/accounts-payable";
import { loadActiveOperationIdsForFinance } from "@/lib/db/queries/active-operation-ids-for-finance";
import { computeDasAmountForCompetenceYm } from "@/lib/utils/das-competence-amount";
import { loadPartnerCommissionRulesContext } from "@/lib/db/partner-commission-settings";
import { resolveOperationCostMonthlyAmount } from "@/lib/utils/operation-cost-amount";
import type { OperationCostCategory } from "@/lib/utils/operation-cost-category";
import {
  competenceMonthFromYm,
  competenceYmFromDate,
  dasCompetenceForPaymentMonth,
  dasDueDateForPaymentMonth,
} from "@/lib/utils/competence-month";

type Db = SupabaseClient<Database>;

function lastDayOfYm(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const year = y ?? 2000;
  const month = m ?? 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
}

function costActiveInMonth(
  startedAt: string,
  endedAt: string | null,
  monthStart: string,
  monthEnd: string,
): boolean {
  if (startedAt > monthEnd) return false;
  if (endedAt && endedAt < monthStart) return false;
  return true;
}

export type GenerateMonthlyPayablesResult = {
  createdIds: string[];
  skipped: { reason: string; key: string }[];
  dasSuggested: { competenceYm: string; amount: number; dueDate: string } | null;
};

export async function generateMonthlyAccountsPayable(
  competenceMonthIso: string,
  options: { includeDas?: boolean },
  client: Db,
): Promise<GenerateMonthlyPayablesResult> {
  const commissionRules = await loadPartnerCommissionRulesContext(client);
  const competenceYm = competenceYmFromDate(competenceMonthIso);
  const monthStart = competenceMonthFromYm(competenceYm);
  const monthEnd = lastDayOfYm(competenceYm);

  const createdIds: string[] = [];
  const skipped: { reason: string; key: string }[] = [];

  const [costsRes, finRes, chargesRes, activeIds, existingRes] =
    await Promise.all([
      client
        .from("operation_costs")
        .select(
          "id, operation_id, label, amount, commission_percent, category, recurrence, started_at, ended_at",
        )
        .is("voided_at", null),
      client
        .from("operation_financials")
        .select("operation_id, monthly_recurring_revenue, tax_rate_pct"),
      client
        .from("client_charges")
        .select("operation_id, status, competence, amount, discount_amount")
        .neq("status", "cancelada"),
      loadActiveOperationIdsForFinance(client),
      client
        .from("accounts_payable")
        .select("id, operation_cost_id, kind, competence_month, status")
        .eq("competence_month", monthStart)
        .neq("status", "cancelada"),
    ]);

  if (costsRes.error) throw new Error(costsRes.error.message);
  if (finRes.error) throw new Error(finRes.error.message);
  if (chargesRes.error) throw new Error(chargesRes.error.message);
  if (existingRes.error) throw new Error(existingRes.error.message);

  const existingCostKeys = new Set(
    (existingRes.data ?? [])
      .filter((r) => r.operation_cost_id)
      .map((r) => `${r.operation_cost_id}`),
  );
  const finByOp = new Map(
    (finRes.data ?? []).map((f) => [
      f.operation_id,
      {
        mrr: f.monthly_recurring_revenue,
        tax: f.tax_rate_pct,
      },
    ]),
  );

  for (const cost of costsRes.data ?? []) {
    if (!activeIds.has(cost.operation_id)) continue;
    if (cost.category === "comissoes" || cost.category === "a_classificar") {
      continue;
    }
    if (cost.recurrence !== "mensal") continue;
    if (
      !costActiveInMonth(cost.started_at, cost.ended_at, monthStart, monthEnd)
    ) {
      continue;
    }
    if (existingCostKeys.has(cost.id)) {
      skipped.push({ reason: "already_exists", key: cost.id });
      continue;
    }

    const fin = finByOp.get(cost.operation_id);
    const monthly = resolveOperationCostMonthlyAmount(
      {
        category: cost.category as OperationCostCategory,
        amount: cost.amount === null ? null : Number(cost.amount),
        commissionPercent:
          cost.commission_percent === null
            ? null
            : Number(cost.commission_percent),
      },
      { chargedRevenue: fin?.mrr ?? null, taxRatePct: fin?.tax ?? null },
      commissionRules,
    );
    if (monthly <= 0) continue;

    const category = accountPayableCategoryFromOperationCost(
      cost.category as Database["public"]["Enums"]["operation_cost_category"],
    );

    const { data, error } = await client
      .from("accounts_payable")
      .insert({
        description: cost.label,
        category,
        kind: "operation_cost",
        competence_month: monthStart,
        due_date: monthEnd,
        amount: monthly,
        status: "prevista",
        operation_id: cost.operation_id,
        operation_cost_id: cost.id,
        auto_generated: true,
      })
      .select("id")
      .single();

    if (error) {
      if (error.code === "23505") {
        skipped.push({ reason: "unique_violation", key: cost.id });
        continue;
      }
      throw new Error(error.message);
    }
    createdIds.push(data.id);
  }

  let dasSuggested: GenerateMonthlyPayablesResult["dasSuggested"] = null;
  if (options.includeDas !== false) {
    const dasCompYm = dasCompetenceForPaymentMonth(competenceYm);
    const dasCompIso = competenceMonthFromYm(dasCompYm);
    const dasDue = dasDueDateForPaymentMonth(competenceYm);

    const { data: existingDas } = await client
      .from("accounts_payable")
      .select("id")
      .eq("kind", "tax_das")
      .eq("competence_month", dasCompIso)
      .neq("status", "cancelada")
      .maybeSingle();

    if (existingDas) {
      skipped.push({ reason: "das_exists", key: dasCompYm });
    } else {
      const totalTax = computeDasAmountForCompetenceYm(
        (chargesRes.data ?? []).map((ch) => ({
          operation_id: ch.operation_id,
          status: ch.status,
          competence: ch.competence,
          amount: Number(ch.amount),
          discount_amount: Number(ch.discount_amount ?? 0),
        })),
        (finRes.data ?? []).map((f) => ({
          operation_id: f.operation_id,
          tax_rate_pct:
            f.tax_rate_pct === null ? null : Number(f.tax_rate_pct),
        })),
        dasCompYm,
      );
      if (totalTax > 0) {
        const { data, error } = await client
          .from("accounts_payable")
          .insert({
            description: formatDasDescription(dasCompYm),
            category: "impostos",
            kind: "tax_das",
            competence_month: dasCompIso,
            due_date: dasDue,
            amount: totalTax,
            status: "prevista",
            auto_generated: true,
          })
          .select("id")
          .single();
        if (error) {
          if (error.code === "23505") {
            skipped.push({ reason: "das_exists", key: dasCompYm });
          } else {
            throw new Error(error.message);
          }
        } else {
          createdIds.push(data.id);
        }
      }
    }
  }

  return { createdIds, skipped, dasSuggested };
}