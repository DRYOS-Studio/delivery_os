import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";

type Db = SupabaseClient<Database>;

export async function assertOperationBelongsToClient(
  db: Db,
  operationId: string,
  clientId: string,
): Promise<void> {
  const { data, error } = await db
    .from("operations")
    .select("id")
    .eq("id", operationId)
    .eq("client_id", clientId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) {
    throw new Error("Operação não pertence a este cliente.");
  }
}

export type ChargeRowForRepoint = {
  id: string;
  paid_amount: number | string | null;
  status: string;
};

export function unpaidChargeIdsForRepoint(rows: ChargeRowForRepoint[]): string[] {
  return rows
    .filter((r) => {
      const paid = r.paid_amount === null ? 0 : Number(r.paid_amount);
      if (paid > 0) return false;
      if (r.status === "paga" || r.status === "cancelada") return false;
      return true;
    })
    .map((r) => r.id);
}

/** Cobranças sem pagamento: prevista/emitida/atrasada com paid_amount nulo ou zero. */
export async function repointUnpaidChargesForContract(
  db: Db,
  contractId: string,
  operationId: string | null,
): Promise<number> {
  const { data: rows, error: readErr } = await db
    .from("client_charges")
    .select("id, paid_amount, status")
    .eq("client_contract_id", contractId);
  if (readErr) throw new Error(readErr.message);

  const ids = unpaidChargeIdsForRepoint(rows ?? []);

  if (ids.length === 0) return 0;

  const { error } = await db
    .from("client_charges")
    .update({ operation_id: operationId })
    .in("id", ids);
  if (error) throw new Error(error.message);
  return ids.length;
}