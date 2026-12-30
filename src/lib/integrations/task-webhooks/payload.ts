import { taskEditHref } from "@/lib/tasks/tasks-view";

export type TaskWebhookActorSnapshot = {
  kind: "profile" | "mcp_token" | "system";
  profile_id?: string;
  display_name?: string;
  mcp_token_id?: string;
  mcp_token_name?: string | null;
};

export type TaskWebhookAssignee = {
  id: string;
  name: string;
};

export type TaskWebhookPayload = {
  event: string;
  occurred_at: string;
  task: {
    id: string;
    title: string;
    status: string;
    previous_status: string | null;
    due_date: string | null;
    operation_id: string;
    operation_name: string;
    client_name: string;
    assignees: TaskWebhookAssignee[];
  } | null;
  actor: TaskWebhookActorSnapshot;
  task_url: string | null;
};

type TaskRow = {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  operation_id: string;
  frente_id: string | null;
  area_id: string | null;
  operation: {
    name: string;
    client: { name: string } | null;
  } | null;
  assignees: Array<{
    person_id: string;
    person: { id: string; name: string } | null;
  }>;
};

export function buildTaskWebhookPayload(input: {
  eventType: string;
  occurredAt: string;
  appBaseUrl: string;
  actorSnapshot: TaskWebhookActorSnapshot;
  previousStatus: string | null;
  /** Status no instante do evento (outbox); prevalece sobre task.status ao enviar. */
  eventStatus: string | null;
  task: TaskRow | null;
  extraPayload?: Record<string, unknown>;
}): TaskWebhookPayload {
  const base: TaskWebhookPayload = {
    event: input.eventType,
    occurred_at: input.occurredAt,
    task: null,
    actor: input.actorSnapshot,
    task_url: null,
  };

  if (input.eventType === "task.webhook_test") {
    return {
      ...base,
      event: "task.webhook_test",
      task: null,
      task_url: null,
    };
  }

  if (!input.task) return base;

  const op = input.task.operation;
  const clientName = op?.client?.name ?? "Cliente";
  const assignees: TaskWebhookAssignee[] = (input.task.assignees ?? [])
    .map((a) =>
      a.person
        ? { id: a.person.id, name: a.person.name }
        : null,
    )
    .filter((x): x is TaskWebhookAssignee => x !== null);

  const path = taskEditHref({
    id: input.task.id,
    operationId: input.task.operation_id,
    frenteId: input.task.frente_id,
    areaId: input.task.area_id,
  });
  const taskUrl = `${input.appBaseUrl.replace(/\/$/, "")}${path}`;
  const statusAtEvent =
    input.eventStatus ??
    (typeof input.extraPayload?.new_status === "string"
      ? input.extraPayload.new_status
      : input.task.status);

  return {
    event: input.eventType,
    occurred_at: input.occurredAt,
    actor: input.actorSnapshot,
    task_url: taskUrl,
    task: {
      id: input.task.id,
      title: input.task.title,
      status: statusAtEvent,
      previous_status: input.previousStatus,
      due_date: input.task.due_date,
      operation_id: input.task.operation_id,
      operation_name: op?.name ?? "Operação",
      client_name: clientName,
      assignees,
    },
  };
}

export function parseActorSnapshot(raw: unknown): TaskWebhookActorSnapshot {
  if (!raw || typeof raw !== "object") return { kind: "system" };
  const o = raw as Record<string, unknown>;
  const kind = o.kind;
  if (kind === "profile" || kind === "mcp_token" || kind === "system") {
    const snap: TaskWebhookActorSnapshot = { kind };
    if (typeof o.profile_id === "string") snap.profile_id = o.profile_id;
    if (typeof o.display_name === "string") snap.display_name = o.display_name;
    if (typeof o.mcp_token_id === "string") snap.mcp_token_id = o.mcp_token_id;
    if (typeof o.mcp_token_name === "string") snap.mcp_token_name = o.mcp_token_name;
    else if (kind === "mcp_token") snap.mcp_token_name = null;
    return snap;
  }
  return { kind: "system" };
}