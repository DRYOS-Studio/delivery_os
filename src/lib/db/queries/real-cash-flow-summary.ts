import { createServer } from "@/lib/db/client";
import { loadPartnerCommissionRulesContext } from "@/lib/db/partner-commission-settings";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { financialSettingsForLoader } from "@/lib/db/queries/financial-settings-for-loader";
import {
  listAccountsPayable,
  type AccountPayableRow,
} from "@/lib/db/queries/accounts-payable";
import {
  computeRealCashFlowSummary,
  type RealCashFlowSummary,
} from "@/lib/utils/real-cash-flow";
import { calendarDateLocalToday } from "@/lib/utils/calendar-date";
import type { CommissionDisbursementRow } from "@/lib/utils/commission-cash-flow-events";

type Db = SupabaseClient<Database>;

function clientNameFromChargeEmbed(
  operations: unknown,
): string | null {
  const op = Array.isArray(operations) ? operations[0] : operations;
  if (!op || typeof op !== "object") return null;
  const clientEmbed = (op as { client?: unknown }).client;
  const client = Array.isArray(clientEmbed) ? clientEmbed[0] : clientEmbed;
  if (!client || typeof client !== "object") return null;
  const name = (client as { name?: unknown }).name;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

export async function loadRealCashFlowSummary(
  asOf: string = calendarDateLocalToday(),
  client?: Db,
  accountsPayablePrefetched?: AccountPayableRow[],
  projectionCompetenceYm?: string,
): Promise<RealCashFlowSummary & { asOf: string }> {
  const supabase = client ?? (await createServer());
  const settings = await financialSettingsForLoader(client);

  const payablesPromise =
    accountsPayablePrefetched !== undefined
      ? Promise.resolve(accountsPayablePrefetched)
      : listAccountsPayable({}, supabase);

  const [
    chargesRes,
    disbRes,
    finRes,
    payables,
    commissionCostsRes,
    partnersRes,
    commissionRules,
  ] = await Promise.all([
    supabase
      .from("client_charges")
      .select(
        `id, operation_id, charge_type, status, competence, due_date, amount, discount_amount, paid_at, paid_amount, gateway_fee, net_received, settled_at,
        operations ( client:clients!fk_operations_client_id ( name ) )`,
      )
      .neq("status", "cancelada"),
    supabase
      .from("client_charge_disbursements")
      .select(
        `id, amount, paid_at, due_date, category, operation_cost_id, client_charge_id, referral_partner_id,
        referral_partners(commission_payment_day),
        client_charges(paid_at, status)`,
      ),
    supabase.from("operation_financials").select("operation_id, tax_rate_pct"),
    payablesPromise,
    supabase
      .from("operation_costs")
      .select(
        "id, operation_id, commission_percent, amount, commission_mode, referral_partner_id, label",
      )
      .eq("category", "comissoes")
      .is("voided_at", null),
    supabase
      .from("referral_partners")
      .select("id, commission_payment_day")
      .is("archived_at", null),
    loadPartnerCommissionRulesContext(supabase),
  ]);

  if (chargesRes.error) throw new Error(chargesRes.error.message);
  if (disbRes.error) throw new Error(disbRes.error.message);
  if (finRes.error) throw new Error(finRes.error.message);
  if (commissionCostsRes.error) throw new Error(commissionCostsRes.error.message);
  if (partnersRes.error) throw new Error(partnersRes.error.message);

  const partnerPaymentDays = new Map<string, number | null>(
    (partnersRes.data ?? []).map((p) => [
      p.id as string,
      p.commission_payment_day as number | null,
    ]),
  );

  const disbursementRows: CommissionDisbursementRow[] = (
    disbRes.data ?? []
  ).map((raw) => {
    const partners = raw.referral_partners as
      | { commission_payment_day: number | null }
      | { commission_payment_day: number | null }[]
      | null;
    const partner = Array.isArray(partners) ? partners[0] : partners;
    const chargeEmbed = raw.client_charges as
      | { paid_at: string | null; status: string }
      | { paid_at: string | null; status: string }[]
      | null;
    const charge = Array.isArray(chargeEmbed) ? chargeEmbed[0] : chargeEmbed;
    return {
      id: raw.id as string,
      amount: Number(raw.amount),
      paid_at: raw.paid_at as string | null,
      due_date: raw.due_date as string | null,
      operation_cost_id: raw.operation_cost_id as string | null,
      client_charge_id: raw.client_charge_id as string,
      referral_partner_id: raw.referral_partner_id as string | null,
      charge_paid_at: charge?.paid_at ?? null,
      commission_payment_day: partner?.commission_payment_day ?? null,
    };
  });

  const paidCharges = (chargesRes.data ?? [])
    .filter((ch) => (ch.paid_amount ?? 0) > 0 && ch.paid_at)
    .map((ch) => ({
      id: ch.id as string,
      operation_id: ch.operation_id as string | null,
      paid_amount:
        ch.paid_amount === null ? null : Number(ch.paid_amount),
      paid_at: ch.paid_at as string | null,
      status: ch.status as string,
      charge_type: ch.charge_type as string,
      competence: ch.competence as string,
    }));

  const summary = computeRealCashFlowSummary({
    initialCashBalance: settings.initialCashBalance ?? 0,
    initialCashDate: settings.initialCashDate,
    charges: (chargesRes.data ?? []).map((ch) => ({
      id: ch.id as string,
      operation_id: ch.operation_id,
      client_name: clientNameFromChargeEmbed(ch.operations),
      status: ch.status,
      competence: ch.competence,
      due_date: ch.due_date,
      amount: Number(ch.amount),
      discount_amount: Number(ch.discount_amount ?? 0),
      paid_at: ch.paid_at,
      paid_amount: ch.paid_amount === null ? null : Number(ch.paid_amount),
      gateway_fee: ch.gateway_fee === null ? null : Number(ch.gateway_fee),
      net_received: ch.net_received === null ? null : Number(ch.net_received),
      settled_at: ch.settled_at,
    })),
    disbursements: disbursementRows.map((d) => ({
      amount: d.amount,
      paid_at: d.paid_at,
      due_date: d.due_date,
    })),
    accountsPayable: payables,
    operationFinancials: (finRes.data ?? []).map((f) => ({
      operation_id: f.operation_id,
      tax_rate_pct:
        f.tax_rate_pct === null ? null : Number(f.tax_rate_pct),
    })),
    commissionProjection: {
      disbursementRows,
      paidCharges,
      commissionCosts: (commissionCostsRes.data ?? []).map((c) => ({
        id: c.id as string,
        operation_id: c.operation_id as string,
        commission_percent:
          c.commission_percent === null
            ? null
            : Number(c.commission_percent),
        amount: c.amount === null ? null : Number(c.amount),
        commission_mode: c.commission_mode as
          | "percent"
          | "fixed_monthly"
          | null,
        referral_partner_id: c.referral_partner_id as string | null,
        label: c.label as string,
      })),
      partnerPaymentDays,
      commissionRules,
    },
    asOf,
    ...(projectionCompetenceYm
      ? { projectionCompetenceYm }
      : {}),
  });

  return { ...summary, asOf };
}