import { createServer } from "@/lib/db/client";
import {
  categorySubtotals,
  type OperationCostCategory,
} from "@/lib/utils/operation-cost-category";
import { loadPartnerCommissionRulesV2Activated } from "@/lib/db/partner-commission-settings";
import { resolveOperationCostMonthlyAmount } from "@/lib/utils/operation-cost-amount";
import { computeTaxMonthlyAmount } from "@/lib/utils/operation-tax";
import { sumTaxableRevenueByOperationForMonth } from "@/lib/utils/operation-taxable-revenue";
import { calendarDateLocalToday } from "@/lib/utils/calendar-date";
import {
  competenceMonthFromYm,
  lastDayOfYm,
  spansCompetenceMonth,
} from "@/lib/utils/competence-month";
import { ACTIVE_STATUSES } from "@/lib/utils/operation-status";
import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";

export type CostRecurrence = Database["public"]["Enums"]["cost_recurrence"];

export type OperationCostRow = {
  id: string;
  operationId: string;
  label: string;
  /** Valor fixo em R$; null em comissões percentuais novas. */
  amount: number | null;
  commissionPercent: number | null;
  commissionMode?: Database["public"]["Enums"]["operation_cost_commission_mode"] | null;
  /** Valor mensal efetivo (R$), derivado de amount ou % sobre MRR líquido de imposto. */
  monthlyAmount: number;
  category: OperationCostCategory;
  recurrence: CostRecurrence;
  startedAt: string;
  endedAt: string | null;
  notes: string | null;
  referralPartnerId: string | null;
  referralPartnerName: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AllocationCost = {
  allocationId: string;
  personId: string;
  personName: string;
  capacityPct: number;
  weeklyHours: number | null;
  effectiveWeeklyHours: number;
  hourlyRate: number | null;
  fixedMonthlyCost: number | null;
  monthlyCost: number;
};

export type OperationCostBreakdown = {
  /** Soma dos custos mensais vigentes (operation_costs recurrence=mensal). */
  fixedCost: number;
  categorySubtotals: Partial<Record<OperationCostCategory, number>>;
  adHocMonthly: number;
  adHocOnceTotal: number;
  adHocItems: OperationCostRow[];
  allocations: AllocationCost[];
  allocationsTotal: number;
  taxRatePct: number | null;
  taxMonthlyAmount: number;
  totalMonthly: number;
  chargedRevenue: number | null;
};

/** Breakdown vigente + custos futuros e projeção quando entrarem em vigor. */
export type OperationMonthlyCostsSnapshot = OperationCostBreakdown & {
  upcomingCosts: OperationCostRow[];
  projectedBreakdown: OperationCostBreakdown | null;
  /** Data (YYYY-MM-DD) a partir da qual a projeção passa a valer (mínimo entre starts futuros). */
  projectedFromDate: string | null;
};

export type RawCostRow = {
  id: string;
  operation_id: string;
  label: string;
  amount: number | string | null;
  commission_percent: number | string | null;
  commission_mode:
    | Database["public"]["Enums"]["operation_cost_commission_mode"]
    | null;
  category: OperationCostCategory;
  recurrence: CostRecurrence;
  started_at: string;
  ended_at: string | null;
  notes: string | null;
  referral_partner_id: string | null;
  referral_partners?: { name: string } | { name: string }[] | null;
  created_at: string;
  updated_at: string;
};

export function mapCost(
  r: RawCostRow,
  finance?: { chargedRevenue?: number | null; taxRatePct?: number | null },
  rules?: { rulesV2Activated?: boolean },
): OperationCostRow {
  const amount =
    r.amount === null || r.amount === undefined ? null : Number(r.amount);
  const commissionPercent =
    r.commission_percent === null || r.commission_percent === undefined
      ? null
      : Number(r.commission_percent);
  const base = {
    id: r.id,
    operationId: r.operation_id,
    label: r.label,
    amount,
    commissionPercent,
    commissionMode: r.commission_mode ?? null,
    category: r.category,
    recurrence: r.recurrence,
    startedAt: r.started_at,
    endedAt: r.ended_at,
    notes: r.notes,
    referralPartnerId: r.referral_partner_id ?? null,
    referralPartnerName: (() => {
      const p = r.referral_partners;
      if (!p) return null;
      if (Array.isArray(p)) return p[0]?.name ?? null;
      return p.name ?? null;
    })(),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
  const monthlyAmount = resolveOperationCostMonthlyAmount(
    {
      category: base.category,
      amount: base.amount,
      commissionPercent: base.commissionPercent,
      commissionMode: base.commissionMode,
    },
    finance,
    rules,
  );
  return { ...base, monthlyAmount };
}

function todayISO(): string {
  return calendarDateLocalToday();
}

function earliestStartedAt(dates: string[]): string | null {
  if (dates.length === 0) return null;
  return dates.reduce((min, d) => (d < min ? d : min));
}

/** Lançamentos anulados (void) ficam fora de listagens e cálculos de margem. */
export function applyOperationCostNotVoided<T extends { is: (column: string, value: null) => T }>(
  query: T,
): T {
  return query.is("voided_at", null);
}

/** Custos vigentes hoje para breakdown mensal (espelha filtros PostgREST). */
export function applyOperationCostVigentForBreakdown<
  T extends {
    is: (column: string, value: null) => T;
    lte: (column: string, value: string) => T;
    or: (filters: string) => T;
  },
>(query: T, today: string): T {
  return applyOperationCostNotVoided(query)
    .lte("started_at", today)
    .or(`ended_at.is.null,ended_at.gte.${today}`);
}

export function applyOperationCostUpcoming<
  T extends {
    is: (column: string, value: null) => T;
    gt: (column: string, value: string) => T;
  },
>(query: T, today: string): T {
  return applyOperationCostNotVoided(query).gt("started_at", today);
}

/** Contrato com `applyOperationCostVigentForBreakdown` (uso em testes). */
export function isOperationCostInMonthlyBreakdown(
  row: {
    voided_at: string | null;
    started_at: string;
    ended_at: string | null;
  },
  today: string,
): boolean {
  if (row.voided_at !== null) return false;
  if (row.started_at > today) return false;
  if (row.ended_at !== null && row.ended_at < today) return false;
  return true;
}

export async function listOperationCosts(
  operationId: string,
): Promise<OperationCostRow[]> {
  const supabase = await createServer();
  const [opRes, costsRes, rulesV2Activated] = await Promise.all([
    supabase
      .from("operation_financials")
      .select("monthly_recurring_revenue, tax_rate_pct")
      .eq("operation_id", operationId)
      .maybeSingle(),
    applyOperationCostNotVoided(
      supabase.from("operation_costs").select("*, referral_partners(name)"),
    )
      .eq("operation_id", operationId)
      .order("started_at", { ascending: false }),
    loadPartnerCommissionRulesV2Activated(supabase),
  ]);
  if (opRes.error)
    throw new Error(`listOperationCosts.operation: ${opRes.error.message}`);
  if (costsRes.error)
    throw new Error(`listOperationCosts: ${costsRes.error.message}`);
  const commissionRules = { rulesV2Activated };
  const chargedRevenue =
    opRes.data?.monthly_recurring_revenue === null ||
    opRes.data?.monthly_recurring_revenue === undefined
      ? null
      : Number(opRes.data.monthly_recurring_revenue);
  const taxRatePct =
    opRes.data?.tax_rate_pct === null || opRes.data?.tax_rate_pct === undefined
      ? null
      : Number(opRes.data.tax_rate_pct);
  return (costsRes.data ?? []).map((r) =>
    mapCost(r as RawCostRow, { chargedRevenue, taxRatePct }, commissionRules),
  );
}

export async function getOperationCost(
  id: string,
): Promise<OperationCostRow | null> {
  const supabase = await createServer();
  const { data, error } = await applyOperationCostNotVoided(
    supabase.from("operation_costs").select("*, referral_partners(name)"),
  )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`getOperationCost: ${error.message}`);
  if (!data) return null;
  const row = data as RawCostRow;
  const { data: fin, error: finErr } = await supabase
    .from("operation_financials")
    .select("monthly_recurring_revenue, tax_rate_pct")
    .eq("operation_id", row.operation_id)
    .maybeSingle();
  if (finErr) throw new Error(`getOperationCost.financials: ${finErr.message}`);
  const mrr =
    fin?.monthly_recurring_revenue === null ||
    fin?.monthly_recurring_revenue === undefined
      ? null
      : Number(fin.monthly_recurring_revenue);
  const taxRatePct =
    fin?.tax_rate_pct === null || fin?.tax_rate_pct === undefined
      ? null
      : Number(fin.tax_rate_pct);
  const rulesV2Activated = await loadPartnerCommissionRulesV2Activated(supabase);
  return mapCost(
    row,
    { chargedRevenue: mrr, taxRatePct },
    { rulesV2Activated },
  );
}

type PersonCompensationJoin = {
  hourly_rate: number | string | null;
  monthly_compensation: number | string | null;
  contracted_weekly_hours: number | string | null;
};

type PersonInJoin = {
  id: string;
  name: string;
  archived_at: string | null;
  compensation: PersonCompensationJoin | PersonCompensationJoin[] | null;
};

type AllocationMetricsJoin = {
  weekly_hours: number | string | null;
  monthly_cost: number | string | null;
};

type FrenteInJoin = {
  id: string;
  operation_id: string;
  archived_at: string | null;
};

type AllocJoin = {
  id: string;
  capacity_weekly_pct: number | string;
  end_date: string | null;
  metrics: AllocationMetricsJoin | AllocationMetricsJoin[] | null;
  person: PersonInJoin | PersonInJoin[] | null;
  frente: FrenteInJoin | FrenteInJoin[] | null;
};

function pickOne<T>(v: T | T[] | null): T | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

export type OperationCostBreakdownInput = {
  chargedRevenue?: number | null;
  taxRatePct?: number | null;
  /** Base mensal de imposto (soma de cobranças). Se omitida, usa chargedRevenue (MRR). */
  taxBaseRevenue?: number | null;
  /** Virada `partner_commission_rules_v2` (10% ref em comissão %). Default false no breakdown puro. */
  rulesV2Activated?: boolean;
};

export function computeBreakdown(
  operationId: string,
  adHocItems: OperationCostRow[],
  allocRows: AllocJoin[],
  finance?: OperationCostBreakdownInput,
): OperationCostBreakdown {
  const chargedRevenue =
    finance?.chargedRevenue === null || finance?.chargedRevenue === undefined
      ? null
      : Number(finance.chargedRevenue);
  const financeContext = {
    chargedRevenue,
    taxRatePct:
      finance?.taxRatePct === null || finance?.taxRatePct === undefined
        ? null
        : Number(finance.taxRatePct),
  };

  const commissionOptions = {
    rulesV2Activated: finance?.rulesV2Activated ?? false,
  };
  const enrichedItems = adHocItems.map((c) => ({
    ...c,
    monthlyAmount: resolveOperationCostMonthlyAmount(
      {
        category: c.category,
        amount: c.amount ?? null,
        commissionPercent: c.commissionPercent ?? null,
        commissionMode: c.commissionMode ?? null,
      },
      financeContext,
      commissionOptions,
    ),
  }));

  const monthlyActive = enrichedItems.filter((c) => c.recurrence === "mensal");
  const adHocMonthly = monthlyActive.reduce((s, c) => s + c.monthlyAmount, 0);
  const adHocOnceTotal = enrichedItems
    .filter((c) => c.recurrence === "unica")
    .reduce((s, c) => s + c.monthlyAmount, 0);
  const subtotals = categorySubtotals(monthlyActive);

  const allocations: AllocationCost[] = [];
  for (const a of allocRows) {
    const frente = pickOne(a.frente);
    const person = pickOne(a.person);
    if (!frente || frente.operation_id !== operationId) continue;
    if (frente.archived_at !== null) continue;
    if (!person || person.archived_at !== null) continue;

    const comp = pickOne(person.compensation);
    const compensation =
      comp?.monthly_compensation === null ||
      comp?.monthly_compensation === undefined
        ? null
        : Number(comp.monthly_compensation);
    const contracted =
      comp?.contracted_weekly_hours === null ||
      comp?.contracted_weekly_hours === undefined
        ? null
        : Number(comp.contracted_weekly_hours);
    const hourlyRateRaw =
      comp?.hourly_rate === null || comp?.hourly_rate === undefined
        ? null
        : Number(comp.hourly_rate);

    const metrics = pickOne(a.metrics);
    const allocWeekly =
      metrics?.weekly_hours === null || metrics?.weekly_hours === undefined
        ? null
        : Number(metrics.weekly_hours);
    const fixedMonthly =
      metrics?.monthly_cost === null || metrics?.monthly_cost === undefined
        ? null
        : Number(metrics.monthly_cost);
    const capPct = Number(a.capacity_weekly_pct);

    let rate: number | null = null;
    if (compensation !== null && contracted !== null && contracted > 0) {
      rate = compensation / (contracted * 4);
    } else if (hourlyRateRaw !== null) {
      rate = hourlyRateRaw;
    }

    let effectiveWeekly: number;
    if (allocWeekly !== null) {
      effectiveWeekly = allocWeekly;
    } else if (contracted !== null && contracted > 0) {
      effectiveWeekly = (capPct / 100) * contracted;
    } else {
      effectiveWeekly = (capPct / 100) * 40;
    }

    const monthly =
      fixedMonthly !== null
        ? fixedMonthly
        : rate !== null
          ? rate * effectiveWeekly * 4
          : 0;

    allocations.push({
      allocationId: a.id,
      personId: person.id,
      personName: person.name,
      capacityPct: capPct,
      weeklyHours: allocWeekly,
      effectiveWeeklyHours: effectiveWeekly,
      hourlyRate: rate,
      fixedMonthlyCost: fixedMonthly,
      monthlyCost: monthly,
    });
  }
  const allocationsTotal = allocations.reduce((s, x) => s + x.monthlyCost, 0);

  const taxRatePct = financeContext.taxRatePct;
  const taxBase =
    finance?.taxBaseRevenue === null || finance?.taxBaseRevenue === undefined
      ? chargedRevenue
      : Number(finance.taxBaseRevenue);
  const taxMonthlyAmount = computeTaxMonthlyAmount(taxBase, taxRatePct);

  return {
    fixedCost: adHocMonthly,
    categorySubtotals: subtotals,
    adHocMonthly,
    adHocOnceTotal,
    adHocItems: enrichedItems,
    allocations,
    allocationsTotal,
    taxRatePct,
    taxMonthlyAmount,
    totalMonthly: adHocMonthly + allocationsTotal + taxMonthlyAmount,
    chargedRevenue,
  };
}

const ALLOC_SELECT_FIELDS = `
  id, capacity_weekly_pct, end_date,
  metrics:allocation_cost_metrics(weekly_hours, monthly_cost),
  person:persons!fk_allocations_person_id(
    id, name, archived_at,
    compensation:person_compensation(hourly_rate, monthly_compensation, contracted_weekly_hours)
  )
`;

export async function getOperationMonthlyCosts(
  operationId: string,
  supabaseClient?: SupabaseClient<Database>,
): Promise<OperationMonthlyCostsSnapshot> {
  const supabase = supabaseClient ?? (await createServer());
  const today = todayISO();
  const refYm = today.slice(0, 7);

  const [opRes, costsRes, upcomingRes, allocRes, chargesRes, rulesV2Activated] =
    await Promise.all([
    supabase
      .from("operation_financials")
      .select("monthly_recurring_revenue, tax_rate_pct")
      .eq("operation_id", operationId)
      .maybeSingle(),
    applyOperationCostVigentForBreakdown(
      supabase.from("operation_costs").select("*"),
      today,
    )
      .eq("operation_id", operationId)
      .order("started_at", { ascending: false }),
    applyOperationCostUpcoming(
      supabase.from("operation_costs").select("*"),
      today,
    )
      .eq("operation_id", operationId)
      .order("started_at", { ascending: true }),
    supabase
      .from("allocations")
      .select(
        `${ALLOC_SELECT_FIELDS},
        frente:frentes!fk_allocations_frente_id!inner(id, operation_id, archived_at)`,
      )
      .eq("frente.operation_id", operationId)
      .is("frente.archived_at", null)
      .or(`end_date.is.null,end_date.gt.${today}`),
    supabase
      .from("client_charges")
      .select("operation_id, status, competence, amount, discount_amount")
      .eq("operation_id", operationId)
      .neq("status", "cancelada"),
    loadPartnerCommissionRulesV2Activated(supabase),
  ]);
  const commissionRules = { rulesV2Activated };
  if (opRes.error)
    throw new Error(
      `getOperationMonthlyCosts.operation: ${opRes.error.message}`,
    );
  if (costsRes.error)
    throw new Error(
      `getOperationMonthlyCosts.costs: ${costsRes.error.message}`,
    );
  if (upcomingRes.error)
    throw new Error(
      `getOperationMonthlyCosts.upcoming: ${upcomingRes.error.message}`,
    );
  if (allocRes.error)
    throw new Error(
      `getOperationMonthlyCosts.allocations: ${allocRes.error.message}`,
    );
  if (chargesRes.error)
    throw new Error(
      `getOperationMonthlyCosts.charges: ${chargesRes.error.message}`,
    );

  const chargedRevenue =
    opRes.data?.monthly_recurring_revenue === null ||
    opRes.data?.monthly_recurring_revenue === undefined
      ? null
      : Number(opRes.data.monthly_recurring_revenue);
  const taxRatePct =
    opRes.data?.tax_rate_pct === null || opRes.data?.tax_rate_pct === undefined
      ? null
      : Number(opRes.data.tax_rate_pct);
  const adHocItems = (costsRes.data ?? []).map((r) =>
    mapCost(
      r as RawCostRow,
      { chargedRevenue, taxRatePct },
      commissionRules,
    ),
  );
  const upcomingCosts = (upcomingRes.data ?? []).map((r) =>
    mapCost(
      r as RawCostRow,
      { chargedRevenue, taxRatePct },
      commissionRules,
    ),
  );
  const allocRows = (allocRes.data ?? []) as unknown as AllocJoin[];
  const taxByOp = sumTaxableRevenueByOperationForMonth(
  (chargesRes.data ?? []).map((c) => ({
      operation_id: c.operation_id,
      status: c.status,
      competence: c.competence,
      amount: Number(c.amount),
      discount_amount: Number(c.discount_amount ?? 0),
    })),
    refYm,
  );
  const taxBaseRevenue = taxByOp.get(operationId) ?? 0;

  const finance = {
    chargedRevenue,
    taxRatePct,
    taxBaseRevenue,
    rulesV2Activated,
  };
  const breakdown = computeBreakdown(
    operationId,
    adHocItems,
    allocRows,
    finance,
  );
  const projectedBreakdown =
    upcomingCosts.length > 0
      ? computeBreakdown(
          operationId,
          [...adHocItems, ...upcomingCosts],
          allocRows,
          finance,
        )
      : null;
  const projectedFromDate = earliestStartedAt(
    upcomingCosts.map((c) => c.startedAt),
  );

  return {
    ...breakdown,
    upcomingCosts,
    projectedBreakdown,
    projectedFromDate,
  };
}

/** Breakdown mensal vigente por operação (mesma lógica que `getOperationMonthlyCosts`). */
export async function getOperationsMonthlyCostsBatch(
  operationIds: string[],
  supabaseClient?: SupabaseClient<Database>,
  refYmOverride?: string,
): Promise<Map<string, OperationCostBreakdown>> {
  const uniqueIds = [...new Set(operationIds)];
  if (uniqueIds.length === 0) return new Map();

  const supabase = supabaseClient ?? (await createServer());
  const rulesV2Activated = await loadPartnerCommissionRulesV2Activated(supabase);
  const commissionRules = { rulesV2Activated };
  const today = todayISO();

  const refYm = refYmOverride ?? today.slice(0, 7);
  const competenceScoped = refYmOverride !== undefined;
  const monthStart = competenceScoped ? competenceMonthFromYm(refYm) : null;
  const monthEnd = competenceScoped ? lastDayOfYm(refYm) : null;

  let costsQuery = applyOperationCostNotVoided(
    supabase.from("operation_costs").select("*"),
  ).in("operation_id", uniqueIds);
  if (competenceScoped && monthStart && monthEnd) {
    costsQuery = costsQuery
      .lte("started_at", monthEnd)
      .or(`ended_at.is.null,ended_at.gte.${monthStart}`);
  } else {
    costsQuery = applyOperationCostVigentForBreakdown(costsQuery, today);
  }

  let allocQuery = supabase
    .from("allocations")
    .select(
      `${ALLOC_SELECT_FIELDS},
        frente:frentes!fk_allocations_frente_id!inner(id, operation_id, archived_at)`,
    )
    .is("frente.archived_at", null)
    .in("frente.operation_id", uniqueIds);
  if (competenceScoped && monthStart) {
    allocQuery = allocQuery.or(`end_date.is.null,end_date.gte.${monthStart}`);
  } else {
    allocQuery = allocQuery.or(`end_date.is.null,end_date.gt.${today}`);
  }

  const [opsRes, costsRes, allocRes, chargesRes] = await Promise.all([
    supabase
      .from("operation_financials")
      .select("operation_id, monthly_recurring_revenue, tax_rate_pct")
      .in("operation_id", uniqueIds),
    costsQuery,
    allocQuery,
    supabase
      .from("client_charges")
      .select("operation_id, status, competence, amount, discount_amount")
      .in("operation_id", uniqueIds)
      .neq("status", "cancelada"),
  ]);
  if (opsRes.error) {
    throw new Error(
      `getOperationsMonthlyCostsBatch.operations: ${opsRes.error.message}`,
    );
  }
  if (costsRes.error) {
    throw new Error(
      `getOperationsMonthlyCostsBatch.costs: ${costsRes.error.message}`,
    );
  }
  if (allocRes.error) {
    throw new Error(
      `getOperationsMonthlyCostsBatch.allocations: ${allocRes.error.message}`,
    );
  }
  if (chargesRes.error) {
    throw new Error(
      `getOperationsMonthlyCostsBatch.charges: ${chargesRes.error.message}`,
    );
  }

  const taxByOp = sumTaxableRevenueByOperationForMonth(
    (chargesRes.data ?? []).map((c) => ({
      operation_id: c.operation_id,
      status: c.status,
      competence: c.competence,
      amount: Number(c.amount),
      discount_amount: Number(c.discount_amount ?? 0),
    })),
    refYm,
  );

  const costsByOp = new Map<string, OperationCostRow[]>();
  for (const r of costsRes.data ?? []) {
    const raw = r as RawCostRow;
    if (
      competenceScoped &&
      monthStart &&
      monthEnd &&
      !spansCompetenceMonth(raw.started_at, raw.ended_at, monthStart, monthEnd)
    ) {
      continue;
    }
    const opMeta = (opsRes.data ?? []).find(
      (o) => o.operation_id === raw.operation_id,
    );
    const chargedForOp =
      opMeta?.monthly_recurring_revenue === null ||
      opMeta?.monthly_recurring_revenue === undefined
        ? null
        : Number(opMeta.monthly_recurring_revenue);
    const taxForOp =
      opMeta?.tax_rate_pct === null || opMeta?.tax_rate_pct === undefined
        ? null
        : Number(opMeta.tax_rate_pct);
    const cost = mapCost(
      raw,
      {
        chargedRevenue: chargedForOp,
        taxRatePct: taxForOp,
      },
      commissionRules,
    );
    const list = costsByOp.get(cost.operationId) ?? [];
    list.push(cost);
    costsByOp.set(cost.operationId, list);
  }

  const allocsByOp = new Map<string, AllocJoin[]>();
  for (const raw of (allocRes.data ?? []) as unknown as AllocJoin[]) {
    const frente = pickOne(raw.frente);
    if (!frente) continue;
    const list = allocsByOp.get(frente.operation_id) ?? [];
    list.push(raw);
    allocsByOp.set(frente.operation_id, list);
  }

  const finByOpId = new Map(
    (opsRes.data ?? []).map((o) => [o.operation_id, o] as const),
  );

  const out = new Map<string, OperationCostBreakdown>();
  for (const opId of uniqueIds) {
    const op = finByOpId.get(opId);
    const chargedRevenue =
      op?.monthly_recurring_revenue === null ||
      op?.monthly_recurring_revenue === undefined
        ? null
        : Number(op?.monthly_recurring_revenue);
    const taxRatePct =
      op?.tax_rate_pct === null || op?.tax_rate_pct === undefined
        ? null
        : Number(op?.tax_rate_pct);
    out.set(
      opId,
      computeBreakdown(
        opId,
        costsByOp.get(opId) ?? [],
        allocsByOp.get(opId) ?? [],
        {
          chargedRevenue,
          taxRatePct,
          taxBaseRevenue: taxByOp.get(opId) ?? 0,
          rulesV2Activated,
        },
      ),
    );
  }
  return out;
}

export async function getActiveOperationsMonthlyCostsTotal(): Promise<number> {
  const supabase = await createServer();
  const today = todayISO();

  const opsRes = await supabase
    .from("operations")
    .select("id, client:clients!inner(archived_at)")
    .is("archived_at", null)
    .is("client.archived_at", null)
    .in("status", ACTIVE_STATUSES);
  if (opsRes.error) {
    throw new Error(
      `getActiveOperationsMonthlyCostsTotal.operations: ${opsRes.error.message}`,
    );
  }
  const opIds = (opsRes.data ?? []).map((o) => o.id);
  if (opIds.length === 0) return 0;

  const [finRes, costsRes, allocRes, rulesV2Activated] = await Promise.all([
    supabase
      .from("operation_financials")
      .select("operation_id, monthly_recurring_revenue, tax_rate_pct")
      .in("operation_id", opIds),
    applyOperationCostVigentForBreakdown(
      supabase.from("operation_costs").select("*"),
      today,
    )
      .in("operation_id", opIds)
      .eq("recurrence", "mensal"),
    supabase
      .from("allocations")
      .select(
        `${ALLOC_SELECT_FIELDS},
        frente:frentes!fk_allocations_frente_id!inner(
          id, operation_id, archived_at,
          operation:operations!fk_frentes_operation_id!inner(archived_at, status)
        )`,
      )
      .is("frente.archived_at", null)
      .is("frente.operation.archived_at", null)
      .in("frente.operation.status", ACTIVE_STATUSES)
      .or(`end_date.is.null,end_date.gt.${today}`),
    loadPartnerCommissionRulesV2Activated(supabase),
  ]);
  const commissionRules = { rulesV2Activated };
  if (finRes.error)
    throw new Error(
      `getActiveOperationsMonthlyCostsTotal.financials: ${finRes.error.message}`,
    );
  if (costsRes.error)
    throw new Error(
      `getActiveOperationsMonthlyCostsTotal.costs: ${costsRes.error.message}`,
    );
  if (allocRes.error)
    throw new Error(
      `getActiveOperationsMonthlyCostsTotal.allocations: ${allocRes.error.message}`,
    );

  const finByOp = new Map(
    (finRes.data ?? []).map((f) => [f.operation_id, f] as const),
  );
  const costsByOp = new Map<string, OperationCostRow[]>();
  for (const r of costsRes.data ?? []) {
    const row = r as RawCostRow;
    const fin = finByOp.get(row.operation_id);
    const chargedForOp =
      fin?.monthly_recurring_revenue === null ||
      fin?.monthly_recurring_revenue === undefined
        ? null
        : Number(fin.monthly_recurring_revenue);
    const taxForOp =
      fin?.tax_rate_pct === null || fin?.tax_rate_pct === undefined
        ? null
        : Number(fin.tax_rate_pct);
    const cost = mapCost(
      row,
      {
        chargedRevenue: chargedForOp,
        taxRatePct: taxForOp,
      },
      commissionRules,
    );
    const list = costsByOp.get(cost.operationId) ?? [];
    list.push(cost);
    costsByOp.set(cost.operationId, list);
  }

  const allocsByOp = new Map<string, AllocJoin[]>();
  for (const raw of (allocRes.data ?? []) as unknown as AllocJoin[]) {
    const frente = pickOne(raw.frente);
    if (!frente) continue;
    const list = allocsByOp.get(frente.operation_id) ?? [];
    list.push(raw);
    allocsByOp.set(frente.operation_id, list);
  }

  let total = 0;
  for (const op of opsRes.data ?? []) {
    const fin = finByOp.get(op.id);
    const chargedRevenue =
      fin?.monthly_recurring_revenue === null ||
      fin?.monthly_recurring_revenue === undefined
        ? null
        : Number(fin.monthly_recurring_revenue);
    const taxRatePct =
      fin?.tax_rate_pct === null || fin?.tax_rate_pct === undefined
        ? null
        : Number(fin.tax_rate_pct);
    const breakdown = computeBreakdown(
      op.id,
      costsByOp.get(op.id) ?? [],
      allocsByOp.get(op.id) ?? [],
      { chargedRevenue, taxRatePct, rulesV2Activated },
    );
    total += breakdown.totalMonthly;
  }
  return total;
}

export async function voidOperationCost(
  id: string,
  reason?: string | null,
  supabaseClient?: SupabaseClient<Database>,
): Promise<{ operationId: string }> {
  const supabase = supabaseClient ?? (await createServer());
  const trimmedReason = reason?.trim() ? reason.trim().slice(0, 500) : null;
  const { data, error } = await supabase
    .from("operation_costs")
    .update({
      voided_at: new Date().toISOString(),
      void_reason: trimmedReason,
    })
    .eq("id", id)
    .is("voided_at", null)
    .select("operation_id")
    .maybeSingle();
  if (error) throw new Error(`voidOperationCost: ${error.message}`);
  if (!data) throw new Error("voidOperationCost: not_found_or_already_voided");
  return { operationId: data.operation_id };
}
