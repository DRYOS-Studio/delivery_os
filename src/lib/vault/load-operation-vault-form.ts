import { createServer } from "@/lib/db/client";
import { getOperation } from "@/lib/db/queries/operations";
import {
  checkClientVaultAccess,
  type ClientVaultAccessResult,
} from "@/lib/vault/client-vault-access";

export type OperationVaultFormLoad =
  | {
      kind: "ok";
      operationId: string;
      clientId: string;
      clientName: string;
      operationName: string;
      operations: { id: string; name: string }[];
    }
  | { kind: "not_found" }
  | {
      kind: "blocked";
      clientId: string;
      access: ClientVaultAccessResult;
    };

export async function loadOperationVaultForm(
  operationId: string,
): Promise<OperationVaultFormLoad> {
  const op = await getOperation(operationId);
  if (!op) return { kind: "not_found" };

  const supabase = await createServer();
  const access = await checkClientVaultAccess(supabase, op.client.id);

  if (access.kind !== "allowed") {
    return { kind: "blocked", clientId: op.client.id, access };
  }

  const { data: ops } = await supabase
    .from("operations")
    .select("id, name")
    .eq("client_id", op.client.id)
    .is("archived_at", null)
    .order("name");

  return {
    kind: "ok",
    operationId: op.id,
    clientId: op.client.id,
    clientName: op.client.name,
    operationName: op.name,
    operations: (ops ?? []).map((row) => ({ id: row.id, name: row.name })),
  };
}