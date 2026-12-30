import { createServer } from "@/lib/db/client";
import { loadPartnerCommissionRulesContext } from "@/lib/db/partner-commission-settings";
import type { PartnerCommissionRulesContext } from "@/lib/utils/partner-commission-rules";
import type { ClientChargeRow } from "@/lib/db/queries/client-charges";
import type { ClientFinancialSummary } from "@/lib/db/queries/client-financial-summary";
import { getClientFinancialSummariesForClients } from "@/lib/db/queries/client-financial-summary";
import {
  applyOperationCostUpcoming,
  applyOperationCostVigentForBreakdown,
  computeBreakdown,
  mapCost,
  type OperationCostBreakdown,
  type OperationCostRow,
  type RawCostRow,
} from "@/lib/db/queries/operation-costs";
import { isDryosInternalFinancialClient } from "@/lib/client-financial/dryos-internal-client";
import {
  listPlannedFutureCharges,
  pickClientChargeHighlight,
  remapClientChargesAsOf,
} from "@/lib/client-financial/charge-highlight";
import {
  computeClientRecurringMargin,
  type RecurringMarginResult,
} from "@/lib/client-financial/recurring-margin";
import type { EnrichedClientFinancialSummary } from "@/lib/client-financial/enriched-client-financial-types";
import { ACTIVE_STATUSES } from "@/lib/utils/operation-status";
import { calendarDateInTimeZone, TASKS_TIME_ZONE } from "@/lib/tasks/due-badge";
import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";

type OpFinanceRow = {
  id: string;
  client_id: string;
  is_delivery: boolean;
  monthly_recurring_revenue: number | null;
  tax_rate_pct: number | null;
};

type AllocJoin = Parameters<typeof computeBreakdown>[2][number];

const ALLOC_SELECT = `
  id, capacity_weekly_pct, end_date,
  metrics:allocation_cost_metrics(weekly_hours, monthly_cost),
  person:persons!fk_allocations_person_id(
    id, name, archived_at,
    compensation:person_compensation(hourly_rate, monthly_compensation, contracted_weekly_hours)
  )
`;

function pickOne<T>(v: T | T[] | null): T | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

function earliestStartedAt(dates: string[]): string | null {
  if (dates.length === 0) return null;
  return dates.reduce((min, d) => (d < min ? d : min));
}

async function loadOpsForEnrichment(
  clientIds: string[],
  supabase: SupabaseClient<Database>,
): Promise<{
  opsByClient: Map<string, OpFinanceRow[]>;
  opIds: string[];
}> {
  if (clientIds.length === 0) {
    return { opsByClient: new Map(), opIds: [] };
  }
  const { data: ops, error } = await supabase
    .from("operations")
    .select("id, client_id, is_delivery, start_date")
    .in("client_id", clientIds)
    .is("archived_at", null)
    .in("status", ACTIVE_STATUSES);
  if (error) throw new Error(`loadOpsForEnrichment: ${error.message}`);
  const rows = ops ?? [];
  const opIds = rows.map((o) => o.id);
  if (opIds.length === 0) {
    return { opsByClient: new Map(), opIds: [] };
  }
  const { data: fins, error: finErr } = await supabase
    .from("operation_financials")
    .select("operation_id, monthly_recurring_revenue, tax_rate_pct")
    .in("operation_id", opIds);
  if (finErr) throw new Error(`loadOpsForEnrichment.financials: ${finErr.message}`);
  const finByOp = new Map(
    (fins ?? []).map((f) => [f.operation_id, f] as const),
  );
  const opsByClient = new Map<string, OpFinanceRow[]>();
  for (const o of rows) {
    const fin = finByOp.get(o.id);
    const row: OpFinanceRow = {
      id: o.id,
      client_id: o.client_id,
      is_delivery: o.is_delivery !== false,
      monthly_recurring_revenue: fin?.monthly_recurring_revenue ?? null,
      tax_rate_pct: fin?.tax_rate_pct ?? null,
    };
    const list = opsByClient.get(o.client_id) ?? [];
    list.push(row);
    opsByClient.set(o.client_id, list);
  }
  return { opsByClient, opIds };
}

async function loadAllocationJoinsByOp(
  opIds: string[],
  supabase: SupabaseClient<Database>,
  today: string,
): Promise<Map<string, AllocJoin[]>> {
  const out = new Map<string, AllocJoin[]>();
  if (opIds.length === 0) return out;
  const { data, error } = await supabase
    .from("allocations")
    .select(
      `${ALLOC_SELECT},
        frente:frentes!fk_allocations_frente_id!inner(id, operation_id, archived_at)`,
    )
    .is("frente.archived_at", null)
    .in("frente.operation_id", opIds)
    .or(`end_date.is.null,end_date.gt.${today}`);
  if (error) throw new Error(`loadAllocationJoinsByOp: ${error.message}`);
  for (const raw of (data ?? []) as unknown as AllocJoin[]) {
    const frente = pickOne(raw.frente);
    if (!frente) continue;
    const list = out.get(frente.operation_id) ?? [];
    list.push(raw);
    out.set(frente.operation_id, list);
  }
  return out;
}

async function loadVigentOperationCostsByOp(
  opIds: string[],
  finByOp: Map<string, OpFinanceRow>,
  supabase: SupabaseClient<Database>,
  asOfDate: string,
  commissionRules: PartnerCommissionRulesContext,
): Promise<Map<string, OperationCostRow[]>> {
  const out = new Map<string, OperationCostRow[]>();
  if (opIds.length === 0) return out;

  const { data, error } = await applyOperationCostVigentForBreakdown(
    supabase.from("operation_costs").select("*, referral_partners(name)"),
    asOfDate,
  ).in("operation_id", opIds);
  if (error) throw new Error(`loadVigentOperationCostsByOp: ${error.message}`);

  for (const raw of data ?? []) {
    const r = raw as RawCostRow;
    const opId = r.operation_id;
    const opFin = finByOp.get(opId);
    const mrr =
      opFin?.monthly_recurring_revenue === null ||
      opFin?.monthly_recurring_revenue === undefined
        ? null
        : Number(opFin.monthly_recurring_revenue);
    const taxRatePct =
      opFin?.tax_rate_pct === null || opFin?.tax_rate_pct === undefined
        ? null
        : Number(opFin.tax_rate_pct);
    const cost = mapCost(r, commissionRules, { chargedRevenue: mrr, taxRatePct });
    const list = out.get(opId) ?? [];
    list.push(cost);
    out.set(opId, list);
  }
  return out;
}

/** Breakdown vigente na data de referência (SP) — só margem recorrente; DRE segue no batch. */
function buildMarginBreakdownsByOp(
  opIds: string[],
  finByOp: Map<string, OpFinanceRow>,
  vigentCostsByOp: Map<string, OperationCostRow[]>,
  allocsByOp: Map<string, AllocJoin[]>,
  commissionRules: PartnerCommissionRulesContext,
): Map<string, OperationCostBreakdown> {
  const out = new Map<string, OperationCostBreakdown>();
  for (const opId of opIds) {
    const op = finByOp.get(opId);
    const finance = op
      ? { ...breakdownFinanceForRecurring(op), commissionRules }
      : undefined;
    out.set(
      opId,
      computeBreakdown(
        opId,
        vigentCostsByOp.get(opId) ?? [],
        allocsByOp.get(opId) ?? [],
        finance,
      ),
    );
  }
  return out;
}

async function loadUpcomingCostsByOp(
  opIds: string[],
  finByOp: Map<string, OpFinanceRow>,
  supabase: SupabaseClient<Database>,
  today: string,
  commissionRules: PartnerCommissionRulesContext,
): Promise<Map<string, OperationCostRow[]>> {
  const out = new Map<string, OperationCostRow[]>();
  if (opIds.length === 0) return out;
  const { data, error } = await applyOperationCostUpcoming(
    supabase.from("operation_costs").select("*, referral_partners(name)"),
    today,
  ).in("operation_id", opIds);
  if (error) throw new Error(`loadUpcomingCostsByOp: ${error.message}`);
  for (const raw of data ?? []) {
    const r = raw as RawCostRow;
    const opId = r.operation_id;
    const opFin = finByOp.get(opId);
    const mrr =
      opFin?.monthly_recurring_revenue === null ||
      opFin?.monthly_recurring_revenue === undefined
        ? null
        : Number(opFin.monthly_recurring_revenue);
    const taxRatePct =
      opFin?.tax_rate_pct === null || opFin?.tax_rate_pct === undefined
        ? null
        : Number(opFin.tax_rate_pct);
    const cost = mapCost(r, commissionRules, { chargedRevenue: mrr, taxRatePct });
    const list = out.get(opId) ?? [];
    list.push(cost);
    out.set(opId, list);
  }
  return out;
}

function breakdownFinanceForRecurring(op: OpFinanceRow) {
  const mrr =
    op.monthly_recurring_revenue === null ||
    op.monthly_recurring_revenue === undefined
      ? 0
      : Number(op.monthly_recurring_revenue);
  const taxRatePct =
    op.tax_rate_pct === null || op.tax_rate_pct === undefined
      ? null
      : Number(op.tax_rate_pct);
  return { chargedRevenue: mrr, taxRatePct };
}

function emptyBreakdownForOp(
  op: OpFinanceRow,
  allocs: AllocJoin[],
  commissionRules: PartnerCommissionRulesContext,
): OperationCostBreakdown {
  return computeBreakdown(op.id, [], allocs, {
    ...breakdownFinanceForRecurring(op),
    commissionRules,
  });
}

function projectedBreakdownForOp(
  op: OpFinanceRow,
  current: OperationCostBreakdown,
  upcoming: OperationCostRow[],
  allocs: AllocJoin[],
  commissionRules: PartnerCommissionRulesContext,
): OperationCostBreakdown {
  return computeBreakdown(
    op.id,
    [...current.adHocItems, ...upcoming],
    allocs,
    { ...breakdownFinanceForRecurring(op), commissionRules },
  );
}

function opMrrAndTax(op: OpFinanceRow) {
  const mrr =
    op.monthly_recurring_revenue === null ||
    op.monthly_recurring_revenue === undefined
      ? 0
      : Number(op.monthly_recurring_revenue);
  const taxRatePct =
    op.tax_rate_pct === null || op.tax_rate_pct === undefined
      ? null
      : Number(op.tax_rate_pct);
  return { mrr, taxRatePct };
}

function enrichOne(
  summary: ClientFinancialSummary,
  clientSlug: string,
  ops: OpFinanceRow[],
  breakdowns: Map<string, OperationCostBreakdown>,
  allocsByOp: Map<string, AllocJoin[]>,
  upcomingByOp: Map<string, OperationCostRow[]>,
  charges: ClientChargeRow[],
  asOfDate: string,
  commissionRules: PartnerCommissionRulesContext,
): EnrichedClientFinancialSummary {
  const isInternal = isDryosInternalFinancialClient(clientSlug);

  const internalMonthlyCost = isInternal ? summary.monthlyCostTotal : null;

  const opSlices = ops.map((op) => {
    const b =
      breakdowns.get(op.id) ??
      emptyBreakdownForOp(op, allocsByOp.get(op.id) ?? [], commissionRules);
    const { mrr, taxRatePct } = opMrrAndTax(op);
    return { mrr, taxRatePct, breakdown: b };
  });

  const hasAnyUpcoming = ops.some(
    (op) => (upcomingByOp.get(op.id) ?? []).length > 0,
  );

  let projectedFromDate: string | null = null;
  const projectedSlices: typeof opSlices = [];

  if (hasAnyUpcoming) {
    for (const op of ops) {
      const current =
        breakdowns.get(op.id) ??
        emptyBreakdownForOp(op, allocsByOp.get(op.id) ?? [], commissionRules);
      const upcoming = upcomingByOp.get(op.id) ?? [];
      const { mrr, taxRatePct } = opMrrAndTax(op);
      const allocs = allocsByOp.get(op.id) ?? [];

      if (upcoming.length === 0) {
        projectedSlices.push({ mrr, taxRatePct, breakdown: current });
        continue;
      }
      const from = earliestStartedAt(upcoming.map((c) => c.startedAt));
      if (from && (!projectedFromDate || from < projectedFromDate)) {
        projectedFromDate = from;
      }
      projectedSlices.push({
        mrr,
        taxRatePct,
        breakdown: projectedBreakdownForOp(
          op,
          current,
          upcoming,
          allocs,
          commissionRules,
        ),
      });
    }
  }

  const recurringMargin: RecurringMarginResult = computeClientRecurringMargin({
    ops: opSlices,
    projectedOps: hasAnyUpcoming ? projectedSlices : null,
    projectedFromDate,
    isInternalClient: isInternal,
  });

  const chargeHighlight = pickClientChargeHighlight(charges);
  const planned = listPlannedFutureCharges(charges, asOfDate).map((c) => ({
    dueDate: c.dueDate,
    amount: c.openAmount,
    chargeType: c.chargeType,
  }));

  return {
    ...summary,
    clientSlug,
    recurringMargin,
    internalMonthlyCost,
    chargeHighlight,
    plannedFutureCharges: planned,
  };
}

export async function loadEnrichedClientFinancialSummaries(
  clientIds: string[],
  options: { includeCac?: boolean } = {},
  supabaseClient?: SupabaseClient<Database>,
): Promise<Map<string, EnrichedClientFinancialSummary>> {
  const uniqueIds = [...new Set(clientIds)];
  const supabase = supabaseClient ?? (await createServer());
  const asOfDate = calendarDateInTimeZone(new Date(), TASKS_TIME_ZONE);

  const [baseMap, slugRows, { opsByClient, opIds }, chargesByClient] =
    await Promise.all([
      getClientFinancialSummariesForClients(uniqueIds, options, supabase),
      supabase.from("clients").select("id, slug").in("id", uniqueIds),
      loadOpsForEnrichment(uniqueIds, supabase),
      (async () => {
        const { listClientChargesForLtvByClients } = await import(
          "@/lib/db/queries/client-charges"
        );
        return listClientChargesForLtvByClients(uniqueIds, supabase);
      })(),
    ]);

  if (slugRows.error) {
    throw new Error(
      `loadEnrichedClientFinancialSummaries.slugs: ${slugRows.error.message}`,
    );
  }
  const slugById = new Map(
    (slugRows.data ?? []).map((r) => [r.id, r.slug] as const),
  );

  const finByOp = new Map<string, OpFinanceRow>();
  for (const ops of opsByClient.values()) {
    for (const op of ops) finByOp.set(op.id, op);
  }

  const commissionRules = await loadPartnerCommissionRulesContext(supabase);

  const [allocsByOp, vigentCostsByOp, upcomingByOp] = await Promise.all([
    loadAllocationJoinsByOp(opIds, supabase, asOfDate),
    loadVigentOperationCostsByOp(
      opIds,
      finByOp,
      supabase,
      asOfDate,
      commissionRules,
    ),
    loadUpcomingCostsByOp(opIds, finByOp, supabase, asOfDate, commissionRules),
  ]);
  const breakdowns = buildMarginBreakdownsByOp(
    opIds,
    finByOp,
    vigentCostsByOp,
    allocsByOp,
    commissionRules,
  );

  const out = new Map<string, EnrichedClientFinancialSummary>();
  for (const clientId of uniqueIds) {
    const summary = baseMap.get(clientId);
    if (!summary) continue;
    const charges = remapClientChargesAsOf(
      chargesByClient.get(clientId) ?? [],
      asOfDate,
    );
    out.set(
      clientId,
      enrichOne(
        summary,
        slugById.get(clientId) ?? "",
        opsByClient.get(clientId) ?? [],
        breakdowns,
        allocsByOp,
        upcomingByOp,
        charges,
        asOfDate,
        commissionRules,
      ),
    );
  }
  return out;
}

export async function getEnrichedClientFinancialSummary(
  clientId: string,
  options: { includeCac?: boolean } = {},
  supabaseClient?: SupabaseClient<Database>,
): Promise<EnrichedClientFinancialSummary> {
  const map = await loadEnrichedClientFinancialSummaries(
    [clientId],
    options,
    supabaseClient,
  );
  const row = map.get(clientId);
  if (!row) {
    throw new Error(`getEnrichedClientFinancialSummary: missing ${clientId}`);
  }
  return row;
}