import { createServer } from "@/lib/db/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { getFinancialSettings } from "@/lib/db/queries/financial-settings";
import { listAccountsPayable } from "@/lib/db/queries/accounts-payable";
import {
  computeRealCashFlowSummary,
  type RealCashFlowSummary,
} from "@/lib/utils/real-cash-flow";
import { calendarDateLocalToday } from "@/lib/utils/calendar-date";

type Db = SupabaseClient<Database>;

export async function loadRealCashFlowSummary(
  asOf: string = calendarDateLocalToday(),
  client?: Db,
): Promise<RealCashFlowSummary & { asOf: string }> {
  const supabase = client ?? (await createServer());
  const settings = await getFinancialSettings(supabase);

  const [chargesRes, disbRes, finRes, payables] = await Promise.all([
    supabase
      .from("client_charges")
      .select(
        "operation_id, status, competence, due_date, amount, discount_amount, paid_at, paid_amount, gateway_fee, net_received, settled_at",
      )
      .neq("status", "cancelada"),
    supabase
      .from("client_charge_disbursements")
      .select("amount, paid_at, due_date, category"),
    supabase.from("operation_financials").select("operation_id, tax_rate_pct"),
    listAccountsPayable({}, supabase),
  ]);

  if (chargesRes.error) throw new Error(chargesRes.error.message);
  if (disbRes.error) throw new Error(disbRes.error.message);
  if (finRes.error) throw new Error(finRes.error.message);

  const summary = computeRealCashFlowSummary({
    initialCashBalance: settings.initialCashBalance ?? 0,
    initialCashDate: settings.initialCashDate,
    charges: (chargesRes.data ?? []).map((ch) => ({
      operation_id: ch.operation_id,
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
    disbursements: (disbRes.data ?? []).map((d) => ({
      amount: Number(d.amount),
      paid_at: d.paid_at,
      due_date: d.due_date,
    })),
    accountsPayable: payables,
    operationFinancials: (finRes.data ?? []).map((f) => ({
      operation_id: f.operation_id,
      tax_rate_pct:
        f.tax_rate_pct === null ? null : Number(f.tax_rate_pct),
    })),
    asOf,
  });

  return { ...summary, asOf };
}