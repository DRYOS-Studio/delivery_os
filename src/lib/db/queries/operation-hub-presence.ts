import { createServer } from "@/lib/db/client";
import type { HubPresenceResult } from "@/lib/utils/hub-more-menu";

async function headCount(
  query: PromiseLike<{ count: number | null; error: { message: string } | null }>,
): Promise<HubPresenceResult> {
  try {
    const { count, error } = await query;
    if (error) return { ok: false };
    return { ok: true, hasRecords: (count ?? 0) > 0 };
  } catch {
    return { ok: false };
  }
}

export type OperationHubPresence = {
  anySlaIncident: HubPresenceResult;
  publicLinks: HubPresenceResult;
};

export async function fetchOperationHubPresence(
  operationId: string,
): Promise<OperationHubPresence> {
  const db = await createServer();

  const [anySlaIncident, publicLinks] = await Promise.all([
    headCount(
      db
        .from("sla_incidents")
        .select("id", { count: "exact", head: true })
        .eq("operation_id", operationId)
        .neq("status", "cancelled"),
    ),
    headCount(
      db
        .from("public_links")
        .select("id", { count: "exact", head: true })
        .eq("operation_id", operationId),
    ),
  ]);

  return { anySlaIncident, publicLinks };
}