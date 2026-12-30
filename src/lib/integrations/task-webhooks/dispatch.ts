import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { validateWebhookDestinationUrl } from "@/lib/notifications/webhook-url-dns";
import {
  buildTaskWebhookPayload,
  parseActorSnapshot,
} from "@/lib/integrations/task-webhooks/payload";
import { signTaskWebhookBody } from "@/lib/integrations/task-webhooks/signature";

const TASK_SELECT = `
  id, title, status, due_date, operation_id, frente_id, area_id,
  operation:operations!fk_tasks_operation_id (
    name,
    client:clients!fk_operations_client_id ( name )
  ),
  assignees:task_assignees (
    person_id,
    person:persons!fk_task_assignees_person_id ( id, name )
  )
`;

export type ClaimedOutboxRow = {
  outbox_id: string;
  destination_id: string;
  target_url: string;
  signing_secret: string;
  event_type: string;
  task_id: string | null;
  comment_id: string | null;
  occurred_at: string;
  actor_snapshot: unknown;
  task_previous_status: string | null;
  task_new_status: string | null;
  payload: unknown;
  attempt_count: number;
};

export async function dispatchTaskWebhookBatch(
  supabase: SupabaseClient<Database>,
  options: { appBaseUrl: string; limit?: number },
): Promise<{ claimed: number; delivered: number; failed: number }> {
  const limit = options.limit ?? 15;
  const { data: rows, error } = await supabase.rpc(
    "claim_task_webhook_outbox_batch",
    { p_limit: limit },
  );
  if (error) throw new Error(error.message);
  const claimed = rows?.length ?? 0;
  let delivered = 0;
  let failed = 0;

  for (const row of rows ?? []) {
    const result = await deliverOne(supabase, row, options.appBaseUrl);
    if (result.ok) delivered += 1;
    else failed += 1;
  }

  return { claimed, delivered, failed };
}

async function deliverOne(
  supabase: SupabaseClient<Database>,
  row: ClaimedOutboxRow,
  appBaseUrl: string,
): Promise<{ ok: boolean }> {
  const urlProblem = await validateWebhookDestinationUrl(row.target_url);
  if (urlProblem) {
    await supabase.rpc("finish_task_webhook_outbox_delivery", {
      p_outbox_id: row.outbox_id,
      p_ok: false,
      p_error: `invalid_url:${urlProblem}`,
    });
    return { ok: false };
  }

  let taskRow: Awaited<ReturnType<typeof loadTask>> = null;
  if (row.task_id && row.event_type !== "task.webhook_test") {
    taskRow = await loadTask(supabase, row.task_id);
  }

  const actor = parseActorSnapshot(row.actor_snapshot);
  const payloadInput: Parameters<typeof buildTaskWebhookPayload>[0] = {
    eventType: row.event_type,
    occurredAt: row.occurred_at,
    appBaseUrl,
    actorSnapshot: actor,
    previousStatus: row.task_previous_status,
    eventStatus: row.task_new_status,
    task: taskRow,
  };
  if (row.payload && typeof row.payload === "object") {
    payloadInput.extraPayload = row.payload as Record<string, unknown>;
  }
  const payload = buildTaskWebhookPayload(payloadInput);

  const body = JSON.stringify(payload);
  const signature = signTaskWebhookBody(body, row.signing_secret);

  let httpStatus: number | null = null;
  let responseExcerpt = "";
  let errMsg: string | null = null;
  let ok = false;

  try {
    const res = await fetch(row.target_url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-DeliveryOS-Signature": signature,
        "X-DeliveryOS-Event": row.event_type,
        "X-DeliveryOS-Delivery-Id": row.outbox_id,
      },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    httpStatus = res.status;
    const text = await res.text();
    responseExcerpt = text.slice(0, 500);
    ok = res.ok;
    if (!ok) errMsg = `http_${res.status}`;
  } catch (e) {
    errMsg = e instanceof Error ? e.message : "fetch_failed";
  }

  const finishArgs: {
    p_outbox_id: string;
    p_ok: boolean;
    p_http_status?: number;
    p_response_excerpt?: string;
    p_error?: string;
  } = {
    p_outbox_id: row.outbox_id,
    p_ok: ok,
  };
  if (httpStatus !== null) finishArgs.p_http_status = httpStatus;
  if (responseExcerpt) finishArgs.p_response_excerpt = responseExcerpt;
  if (errMsg) finishArgs.p_error = errMsg;
  await supabase.rpc("finish_task_webhook_outbox_delivery", finishArgs);

  return { ok };
}

async function loadTask(
  supabase: SupabaseClient<Database>,
  taskId: string,
): Promise<{
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  operation_id: string;
  frente_id: string | null;
  area_id: string | null;
  operation: { name: string; client: { name: string } | null } | null;
  assignees: Array<{
    person_id: string;
    person: { id: string; name: string } | null;
  }>;
} | null> {
  const { data, error } = await supabase
    .from("tasks")
    .select(TASK_SELECT)
    .eq("id", taskId)
    .maybeSingle();
  if (error || !data) return null;
  return data as {
    id: string;
    title: string;
    status: string;
    due_date: string | null;
    operation_id: string;
    frente_id: string | null;
    area_id: string | null;
    operation: { name: string; client: { name: string } | null } | null;
    assignees: Array<{
      person_id: string;
      person: { id: string; name: string } | null;
    }>;
  };
}