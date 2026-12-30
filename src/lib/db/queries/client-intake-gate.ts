import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import {
  clientCanCreateOperationFromGate,
  type ContractGateSnapshot,
  type ContractSummary,
} from "@/lib/client-intake/contract-gate";

export type PrimaryContractFinancials = {
  monthlyValue: number | null;
  implementationFee: number | null;
  firstBillingDate: string | null;
};

export type ClientIntakeGateView = ContractGateSnapshot & {
  canCreateOperation: boolean;
  primaryContractId: string | null;
  vigenteContract: ContractSummary | null;
  primaryContractFinancials: PrimaryContractFinancials | null;
};

export async function loadClientIntakeGateView(
  supabase: SupabaseClient<Database>,
  clientId: string,
): Promise<ClientIntakeGateView> {
  const [{ data: gate }, { count: opCount }, { data: contracts }] = await Promise.all([
    supabase
      .from("client_contract_gates")
      .select("client_id, override_at")
      .eq("client_id", clientId)
      .maybeSingle(),
    supabase
      .from("operations")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId),
    supabase
      .from("client_contracts")
      .select(
        "id, status, status_changed_at, start_date, signature_status, monthly_value, implementation_fee, first_billing_date",
      )
      .eq("client_id", clientId)
      .order("created_at", { ascending: false }),
  ]);

  const contractSummaries: ContractSummary[] = (contracts ?? []).map((c) => ({
    id: c.id,
    status: c.status,
    statusChangedAt: c.status_changed_at,
    startDate: c.start_date,
    signatureStatus: c.signature_status,
  }));

  const snap: ContractGateSnapshot = {
    inGate: Boolean(gate),
    overrideAt: gate?.override_at ?? null,
    hasAnyOperation: (opCount ?? 0) > 0,
    contracts: contractSummaries,
  };

  const vigente =
    contractSummaries.find((c) => c.status === "vigente") ?? null;
  const primaryRow = contracts?.[0] ?? null;

  return {
    ...snap,
    canCreateOperation: clientCanCreateOperationFromGate(snap),
    primaryContractId: contractSummaries[0]?.id ?? null,
    vigenteContract: vigente,
    primaryContractFinancials: primaryRow
      ? {
          monthlyValue: primaryRow.monthly_value,
          implementationFee: primaryRow.implementation_fee,
          firstBillingDate: primaryRow.first_billing_date,
        }
      : null,
  };
}

export async function listClientIdsBlockedForOperationCreate(
  supabase: SupabaseClient<Database>,
): Promise<string[]> {
  const { data: gates, error } = await supabase
    .from("client_contract_gates")
    .select("client_id, override_at")
    .is("override_at", null);
  if (error) throw new Error(`listClientIdsBlockedForOperationCreate: ${error.message}`);
  const candidateIds = (gates ?? []).map((g) => g.client_id);
  if (candidateIds.length === 0) return [];

  const [{ data: ops }, { data: vigenteContracts }] = await Promise.all([
    supabase.from("operations").select("client_id").in("client_id", candidateIds),
    supabase
      .from("client_contracts")
      .select("client_id")
      .in("client_id", candidateIds)
      .eq("status", "vigente"),
  ]);

  const hasOp = new Set((ops ?? []).map((o) => o.client_id));
  const hasVigente = new Set((vigenteContracts ?? []).map((c) => c.client_id));

  return candidateIds.filter((id) => !hasOp.has(id) && !hasVigente.has(id));
}