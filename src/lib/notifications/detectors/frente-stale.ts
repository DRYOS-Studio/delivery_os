import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { filterPendingNotifications } from "@/lib/notifications/dedup";
import { resolveOperationWebhookFromDb } from "@/lib/notifications/webhook-resolve";

const STALE_DAYS_THRESHOLD = 7;

export type StaleFrenteToNotify = {
  frente_id: string;
  frente_name: string;
  actionable_status: string;
  stale_days: number;
  operation_id: string;
  operation_name: string;
  client_id: string;
  client_name: string;
  webhook_url: string;
};

type FrenteRow = {
  id: string;
  name: string;
  actionable_status: string;
  actionable_status_since: string;
  operation:
    | {
        id: string;
        name: string;
        notification_webhook_url: string | null;
        archived_at: string | null;
        client: { id: string; name: string } | { id: string; name: string }[] | null;
      }
    | {
        id: string;
        name: string;
        notification_webhook_url: string | null;
        archived_at: string | null;
        client: { id: string; name: string } | { id: string; name: string }[] | null;
      }[]
    | null;
};

function pickOne<T>(v: T | T[] | null): T | null {
  if (!v) return null;
  if (Array.isArray(v)) return v[0] ?? null;
  return v;
}

/**
 * Lista frentes paradas (actionable_status_since > 7 dias) cuja Operação tem
 * webhook configurado e que ainda não receberam notificação com sucesso nas últimas 24h.
 */
export async function listStaleFrentesPendingNotification(
  supabase: SupabaseClient<Database>,
): Promise<StaleFrenteToNotify[]> {
  const staleThreshold = new Date(
    Date.now() - STALE_DAYS_THRESHOLD * 86_400_000,
  ).toISOString();

  // 1. Carrega frentes stale com op vinculada
  const { data: frentes, error: e1 } = await supabase
    .from("frentes")
    .select(
      `
      id,
      name,
      actionable_status,
      actionable_status_since,
      operation:operations!inner (
        id,
        name,
        archived_at,
        client:clients!inner ( id, name )
      )
    `,
    )
    .is("archived_at", null)
    .lt("actionable_status_since", staleThreshold);

  if (e1) {
    throw new Error(`detector.frente_stale: ${e1.message}`);
  }

  const rows = (frentes ?? []) as unknown as FrenteRow[];

  const webhookByOp = new Map<string, string | null>();

  // 2. Filtra in-memory por Op ativa + URL configurada
  const candidates: StaleFrenteToNotify[] = [];
  for (const f of rows) {
    const op = pickOne(f.operation);
    if (!op || op.archived_at !== null) continue;
    let webhook = webhookByOp.get(op.id) ?? null;
    if (!webhookByOp.has(op.id)) {
      webhook = await resolveOperationWebhookFromDb(supabase, op.id);
      webhookByOp.set(op.id, webhook);
    }
    if (!webhook) continue;
    const client = pickOne(op.client);
    if (!client) continue;
    const staleMs = Date.now() - new Date(f.actionable_status_since).getTime();
    const stale_days = Math.floor(staleMs / 86_400_000);
    candidates.push({
      frente_id: f.id,
      frente_name: f.name,
      actionable_status: f.actionable_status,
      stale_days,
      operation_id: op.id,
      operation_name: op.name,
      client_id: client.id,
      client_name: client.name,
      webhook_url: webhook,
    });
  }

  return filterPendingNotifications(
    supabase,
    "frente_stale",
    candidates,
    (c) => c.frente_id,
  );
}
