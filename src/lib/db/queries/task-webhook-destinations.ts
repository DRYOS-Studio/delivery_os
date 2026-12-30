import { createServer } from "@/lib/db/client";

export type TaskWebhookDestinationRow = {
  id: string;
  name: string;
  target_url: string;
  enabled: boolean;
  event_task_created: boolean;
  event_task_status_changed: boolean;
  event_task_completed: boolean;
  event_task_comment_added: boolean;
  signing_secret_prefix: string | null;
  created_at: string;
  updated_at: string;
};

export type TaskWebhookEnqueueErrorRow = {
  id: string;
  context: string;
  task_id: string | null;
  comment_id: string | null;
  sqlstate: string | null;
  message: string;
  created_at: string;
};

export type TaskWebhookDeliveryRow = {
  id: string;
  destination_id: string;
  event_type: string;
  task_id: string | null;
  status: string;
  attempt_count: number;
  last_http_status: number | null;
  last_error: string | null;
  created_at: string;
  delivered_at: string | null;
};

const DESTINATION_SELECT =
  "id, name, target_url, enabled, event_task_created, event_task_status_changed, event_task_completed, event_task_comment_added, signing_secret_prefix, created_at, updated_at";

export async function listTaskWebhookDestinations(): Promise<
  TaskWebhookDestinationRow[]
> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("task_webhook_destinations")
    .select(DESTINATION_SELECT)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as TaskWebhookDestinationRow[];
}

export async function listRecentTaskWebhookDeliveries(
  limit = 30,
): Promise<TaskWebhookDeliveryRow[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("task_webhook_outbox")
    .select(
      "id, destination_id, event_type, task_id, status, attempt_count, last_http_status, last_error, created_at, delivered_at",
    )
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as TaskWebhookDeliveryRow[];
}

export async function listRecentTaskWebhookEnqueueErrors(
  limit = 25,
): Promise<TaskWebhookEnqueueErrorRow[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("task_webhook_enqueue_errors")
    .select(
      "id, context, task_id, comment_id, sqlstate, message, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as TaskWebhookEnqueueErrorRow[];
}