import { cache } from "react";
import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";

export const FINANCIAL_SETTINGS_SINGLETON_ID =
  "00000000-0000-0000-0000-000000000001";

export type FinancialSettingsRow = {
  id: string;
  initialCashBalance: number | null;
  initialCashDate: string | null;
  monthlyProfitGoal: number;
  notes: string | null;
  updatedAt: string;
};

function mapRow(r: Database["public"]["Tables"]["financial_settings"]["Row"]): FinancialSettingsRow {
  return {
    id: r.id,
    initialCashBalance:
      r.initial_cash_balance === null || r.initial_cash_balance === undefined
        ? null
        : Number(r.initial_cash_balance),
    initialCashDate: r.initial_cash_date,
    monthlyProfitGoal: Number(r.monthly_profit_goal ?? 25000),
    notes: r.notes,
    updatedAt: r.updated_at,
  };
}

async function fetchFinancialSettings(
  db: SupabaseClient<Database>,
): Promise<FinancialSettingsRow> {
  const { data, error } = await db
    .from("financial_settings")
    .select(
      "id, initial_cash_balance, initial_cash_date, monthly_profit_goal, notes, created_at, updated_at",
    )
    .eq("id", FINANCIAL_SETTINGS_SINGLETON_ID)
    .maybeSingle();
  if (error) throw new Error(`getFinancialSettings: ${error.message}`);
  if (!data) {
    return {
      id: FINANCIAL_SETTINGS_SINGLETON_ID,
      initialCashBalance: null,
      initialCashDate: null,
      monthlyProfitGoal: 25000,
      notes: null,
      updatedAt: new Date().toISOString(),
    };
  }
  return mapRow(data);
}

/** Por requisição RSC (sem argumento) — deduplica leituras no financeiro/overview. */
export const getFinancialSettings = cache(async (): Promise<FinancialSettingsRow> => {
  const db = await createServer();
  return fetchFinancialSettings(db);
});

/** Cliente Supabase explícito (MCP, jobs) — fora do cache por request. */
export async function getFinancialSettingsWithClient(
  supabase: SupabaseClient<Database>,
): Promise<FinancialSettingsRow> {
  return fetchFinancialSettings(supabase);
}

export async function upsertFinancialSettings(
  input: {
    initialCashBalance: number | null;
    initialCashDate: string | null;
    monthlyProfitGoal: number;
    notes: string | null;
  },
  supabase?: SupabaseClient<Database>,
): Promise<FinancialSettingsRow> {
  const db = supabase ?? (await createServer());
  const { data, error } = await db
    .from("financial_settings")
    .upsert(
      {
        id: FINANCIAL_SETTINGS_SINGLETON_ID,
        initial_cash_balance: input.initialCashBalance,
        initial_cash_date: input.initialCashDate,
        monthly_profit_goal: input.monthlyProfitGoal,
        notes: input.notes,
      },
      { onConflict: "id" },
    )
    .select(
      "id, initial_cash_balance, initial_cash_date, monthly_profit_goal, notes, created_at, updated_at",
    )
    .single();
  if (error) throw new Error(`upsertFinancialSettings: ${error.message}`);
  return mapRow(data);
}