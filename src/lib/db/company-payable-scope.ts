import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertOperationBelongsToClient } from "@/lib/db/client-contract-operation";

type Db = SupabaseClient<Database>;

export function companyPayableScopeError(
  clientId: string | null,
  operationId: string | null,
): string | null {
  if (operationId && !clientId) {
    return "Informe client_id quando houver operation_id.";
  }
  return null;
}

export async function assertCompanyPayableScope(
  db: Db,
  clientId: string | null,
  operationId: string | null,
): Promise<void> {
  const local = companyPayableScopeError(clientId, operationId);
  if (local) throw new Error(local);
  if (operationId && clientId) {
    await assertOperationBelongsToClient(db, operationId, clientId);
  }
}