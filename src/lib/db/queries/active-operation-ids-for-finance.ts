import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ACTIVE_STATUSES,
  isActiveStatus,
  type OperationStatus,
} from "@/lib/utils/operation-status";

type Db = SupabaseClient<Database>;

type OpRow = {
  id: string;
  archived_at: string | null;
  status: string;
  client: { archived_at: string | null } | { archived_at: string | null }[];
};

function clientArchived(
  client: OpRow["client"],
): boolean {
  const one = Array.isArray(client) ? (client[0] ?? null) : client;
  return one?.archived_at != null;
}

export function operationIdsActiveForFinanceFromRows(rows: OpRow[]): Set<string> {
  const ids = new Set<string>();
  for (const o of rows) {
    if (o.archived_at) continue;
    if (clientArchived(o.client)) continue;
    if (!isActiveStatus(o.status as OperationStatus)) continue;
    ids.add(o.id);
  }
  return ids;
}

export async function loadActiveOperationIdsForFinance(
  supabase: Db,
): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("operations")
    .select("id, archived_at, status, client:clients!inner(archived_at)");
  if (error) throw new Error(error.message);
  return operationIdsActiveForFinanceFromRows((data ?? []) as OpRow[]);
}

export function isOperationActiveForFinanceProjection(
  operationId: string | null | undefined,
  activeIds: Set<string>,
): boolean {
  if (!operationId) return true;
  return activeIds.has(operationId);
}