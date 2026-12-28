import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { competenceMonthFromYm } from "@/lib/utils/competence-month";
import type { ContractPriceStepSlice } from "@/lib/utils/contract-price-steps";

export type ContractPriceStepRow = {
  id: string;
  contractId: string;
  effectiveFrom: string;
  monthlyAmount: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

type Db = SupabaseClient<Database>;

const SELECT =
  "id, contract_id, effective_from, monthly_amount, notes, created_at, updated_at";

type Raw = {
  id: string;
  contract_id: string;
  effective_from: string;
  monthly_amount: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

function mapRow(r: Raw): ContractPriceStepRow {
  return {
    id: r.id,
    contractId: r.contract_id,
    effectiveFrom: r.effective_from,
    monthlyAmount: Number(r.monthly_amount),
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function toPriceStepSlices(
  rows: ContractPriceStepRow[],
): ContractPriceStepSlice[] {
  return rows.map((r) => ({
    effectiveFrom: r.effectiveFrom,
    monthlyAmount: r.monthlyAmount,
  }));
}

export async function listContractPriceSteps(
  contractId: string,
  client?: Db,
): Promise<ContractPriceStepRow[]> {
  const supabase = client ?? (await createServer());
  const { data, error } = await supabase
    .from("contract_price_steps")
    .select(SELECT)
    .eq("contract_id", contractId)
    .order("effective_from", { ascending: true });
  if (error) throw new Error(`listContractPriceSteps: ${error.message}`);
  return ((data ?? []) as Raw[]).map(mapRow);
}

export async function upsertContractPriceStep(
  input: {
    contractId: string;
    effectiveFromYm: string;
    monthlyAmount: number;
    notes?: string | null;
  },
  client?: Db,
): Promise<ContractPriceStepRow> {
  const supabase = client ?? (await createServer());
  const effective_from = competenceMonthFromYm(input.effectiveFromYm);
  const { data, error } = await supabase
    .from("contract_price_steps")
    .upsert(
      {
        contract_id: input.contractId,
        effective_from,
        monthly_amount: input.monthlyAmount,
        notes: input.notes ?? null,
      },
      { onConflict: "contract_id,effective_from" },
    )
    .select(SELECT)
    .single();
  if (error) throw new Error(`upsertContractPriceStep: ${error.message}`);
  return mapRow(data as Raw);
}

export async function deleteContractPriceStep(
  id: string,
  client?: Db,
): Promise<void> {
  const supabase = client ?? (await createServer());
  const { error } = await supabase
    .from("contract_price_steps")
    .delete()
    .eq("id", id);
  if (error) throw new Error(`deleteContractPriceStep: ${error.message}`);
}