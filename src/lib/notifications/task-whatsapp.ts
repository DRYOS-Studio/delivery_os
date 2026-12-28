import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdmin } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
import { getTaskStatusCatalog } from "@/lib/db/queries/task-statuses";
import {
  isDoneStatus,
  statusLabel,
} from "@/lib/tasks/task-status-catalog";
import {
  calendarDateFromValue,
  calendarDateLocalToday,
  formatCalendarDateBR,
} from "@/lib/utils/calendar-date";
import { normalizePhoneToE164 } from "@/lib/utils/phone";
import {
  overdueBatchTemplateChoice,
  buildOverdueTasksSummaryList,
  sanitizeWhatsAppTemplateParam,
  type OverdueSummaryListItem,
} from "./whatsapp-template-text";
import {
  sendZernioWhatsAppTemplate,
  type ZernioTemplateName,
} from "./zernio-whatsapp";

export function personFirstName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return "Olá";
  const first = trimmed.split(/\s+/)[0];
  return first ?? trimmed;
}

export function formatTaskDueDateForTemplate(
  dueDate: string | null | undefined,
): string {
  const ymd = calendarDateFromValue(dueDate);
  if (!ymd) return "Sem prazo";
  return formatCalendarDateBR(ymd);
}

export async function taskChargeStatusLabel(
  status: string,
  dueDate: string | null | undefined,
  catalog?: Awaited<ReturnType<typeof getTaskStatusCatalog>>,
): Promise<string> {
  const cat = catalog ?? (await getTaskStatusCatalog());
  const ymd = calendarDateFromValue(dueDate);
  const today = calendarDateLocalToday();
  if (ymd && ymd < today && !isDoneStatus(status, cat)) {
    return "Atrasada";
  }
  return statusLabel(status, cat);
}

export function buildClientOperationLabel(
  clientName: string | null | undefined,
  operationName: string,
): string {
  if (clientName?.trim()) {
    return `${clientName.trim()} — ${operationName}`;
  }
  return operationName;
}

type TaskWhatsAppContext = {
  taskId: string;
  operationId: string;
  title: string;
  dueDate: string | null;
  status: string;
  operationName: string;
  clientName: string | null;
};

async function loadTaskContext(
  admin: SupabaseClient<Database>,
  taskId: string,
): Promise<TaskWhatsAppContext | null> {
  const { data, error } = await admin
    .from("tasks")
    .select(
      `
      id, title, due_date, status, operation_id,
      operation:operations!fk_tasks_operation_id (
        name,
        client:clients!fk_operations_client_id ( name )
      )
    `,
    )
    .eq("id", taskId)
    .maybeSingle();

  if (error || !data) return null;
  const operation = Array.isArray(data.operation)
    ? data.operation[0]
    : data.operation;
  const client = operation?.client
    ? Array.isArray(operation.client)
      ? operation.client[0]
      : operation.client
    : null;

  return {
    taskId: data.id,
    operationId: data.operation_id,
    title: data.title,
    dueDate: calendarDateFromValue(data.due_date),
    status: data.status,
    operationName: operation?.name ?? "Operação",
    clientName: client?.name ?? null,
  };
}

export async function resolvePersonWhatsAppE164(
  admin: SupabaseClient<Database>,
  personId: string,
): Promise<string | null> {
  const { data: person, error } = await admin
    .from("persons")
    .select("whatsapp, kind")
    .eq("id", personId)
    .maybeSingle();
  if (error || !person) return null;

  const fromPerson = normalizePhoneToE164(person.whatsapp);
  if (fromPerson) return fromPerson;

  if (person.kind === "external") {
    const { data: contact } = await admin
      .from("person_external_contacts")
      .select("phone")
      .eq("person_id", personId)
      .maybeSingle();
    return normalizePhoneToE164(contact?.phone);
  }
  return null;
}

async function loadPersonName(
  admin: SupabaseClient<Database>,
  personId: string,
): Promise<string | null> {
  const { data } = await admin
    .from("persons")
    .select("name")
    .eq("id", personId)
    .maybeSingle();
  return data?.name ?? null;
}

export async function sendTaskAssignedWhatsAppToPerson(params: {
  taskId: string;
  personId: string;
  supabaseAdmin?: SupabaseClient<Database>;
}): Promise<void> {
  const admin = params.supabaseAdmin ?? createAdmin();
  const ctx = await loadTaskContext(admin, params.taskId);
  if (!ctx) return;

  const phone = await resolvePersonWhatsAppE164(admin, params.personId);
  if (!phone) return;

  const name = await loadPersonName(admin, params.personId);
  if (!name) return;

  const opLabel = buildClientOperationLabel(ctx.clientName, ctx.operationName);
  const templateParams = [
    personFirstName(name),
    opLabel,
    ctx.title,
    formatTaskDueDateForTemplate(ctx.dueDate),
  ];

  await sendZernioWhatsAppTemplate({
    eventType: "whatsapp_task_assigned",
    operationId: ctx.operationId,
    taskId: ctx.taskId,
    personId: params.personId,
    phoneE164: phone,
    templateName: "deliveryos_tarefa_atribuida",
    templateParams,
    supabaseAdmin: admin,
  });
}

export async function sendTaskChargeWhatsAppToPerson(params: {
  taskId: string;
  personId: string;
  supabaseAdmin?: SupabaseClient<Database>;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const admin = params.supabaseAdmin ?? createAdmin();
  const ctx = await loadTaskContext(admin, params.taskId);
  if (!ctx) return { ok: false, error: "task_not_found" };

  const phone = await resolvePersonWhatsAppE164(admin, params.personId);
  if (!phone) return { ok: false, error: "no_whatsapp" };

  const name = await loadPersonName(admin, params.personId);
  if (!name) return { ok: false, error: "person_not_found" };

  const opLabel = buildClientOperationLabel(ctx.clientName, ctx.operationName);
  const statusText = await taskChargeStatusLabel(ctx.status, ctx.dueDate);
  const templateParams = [
    personFirstName(name),
    opLabel,
    ctx.title,
    formatTaskDueDateForTemplate(ctx.dueDate),
    statusText,
  ];

  const result = await sendZernioWhatsAppTemplate({
    eventType: "whatsapp_task_charge",
    operationId: ctx.operationId,
    taskId: ctx.taskId,
    personId: params.personId,
    phoneE164: phone,
    templateName: "deliveryos_cobranca_tarefa",
    templateParams,
    supabaseAdmin: admin,
  });

  if ("skipped" in result && result.skipped) {
    return { ok: true, skipped: true };
  }
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return { ok: true };
}

/** Fire-and-forget: notifica novos responsáveis com template de atribuição. */
export function notifyTaskAssignedWhatsAppFireAndForget(
  taskId: string,
  personIds: string[],
): void {
  const unique = Array.from(new Set(personIds));
  if (unique.length === 0) return;
  void (async () => {
    for (const personId of unique) {
      try {
        await sendTaskAssignedWhatsAppToPerson({ taskId, personId });
      } catch (e) {
        console.error("[task-whatsapp] assigned notify failed", {
          taskId,
          personId,
          error: e instanceof Error ? e.message : e,
        });
      }
    }
  })();
}

export type OverdueTaskForPerson = {
  taskId: string;
  operationId: string;
  title: string;
  dueDate: string | null;
  status: string;
  clientName: string | null;
  operationName: string;
};

export async function listOverdueTasksForPerson(
  admin: SupabaseClient<Database>,
  personId: string,
): Promise<OverdueTaskForPerson[]> {
  const catalog = await getTaskStatusCatalog();
  const today = calendarDateLocalToday();

  const { data, error } = await admin
    .from("task_assignees")
    .select(
      `
      task:tasks!fk_task_assignees_task_id (
        id, title, due_date, status, operation_id,
        operation:operations!fk_tasks_operation_id (
          name, archived_at,
          client:clients!fk_operations_client_id ( name )
        )
      )
    `,
    )
    .eq("person_id", personId);

  if (error) throw new Error(`listOverdueTasksForPerson: ${error.message}`);

  const rows: OverdueTaskForPerson[] = [];
  for (const row of data ?? []) {
    const task = Array.isArray(row.task) ? row.task[0] : row.task;
    if (!task) continue;
    const operation = Array.isArray(task.operation)
      ? task.operation[0]
      : task.operation;
    if (operation?.archived_at) continue;
    const due = calendarDateFromValue(task.due_date);
    if (!due || due >= today) continue;
    if (isDoneStatus(task.status, catalog)) continue;
    const client = operation?.client
      ? Array.isArray(operation.client)
        ? operation.client[0]
        : operation.client
      : null;
    rows.push({
      taskId: task.id,
      operationId: task.operation_id,
      title: task.title,
      dueDate: due,
      status: task.status,
      clientName: client?.name ?? null,
      operationName: operation?.name ?? "Operação",
    });
  }

  rows.sort((a, b) => {
    const d = (a.dueDate ?? "").localeCompare(b.dueDate ?? "");
    if (d !== 0) return d;
    return a.title.localeCompare(b.title);
  });
  return rows;
}

function overdueListItemsFromTasks(
  tasks: OverdueTaskForPerson[],
): OverdueSummaryListItem[] {
  return tasks.map((t) => ({
    clientOrOperationLabel: t.clientName?.trim() || t.operationName,
    title: t.title,
    dueDateLabel: formatTaskDueDateForTemplate(t.dueDate),
  }));
}

export async function sendOverdueSummaryWhatsAppToPerson(params: {
  personId: string;
  tasks: OverdueTaskForPerson[];
  supabaseAdmin?: SupabaseClient<Database>;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const admin = params.supabaseAdmin ?? createAdmin();
  const tasks = params.tasks;
  if (tasks.length < 2) {
    return { ok: false, error: "insufficient_overdue_tasks" };
  }

  const phone = await resolvePersonWhatsAppE164(admin, params.personId);
  if (!phone) return { ok: false, error: "no_whatsapp" };

  const name = await loadPersonName(admin, params.personId);
  if (!name) return { ok: false, error: "person_not_found" };

  const { line } = buildOverdueTasksSummaryList(
    overdueListItemsFromTasks(tasks),
  );
  const templateParams = [
    personFirstName(name),
    String(tasks.length),
    line,
  ].map((p) => sanitizeWhatsAppTemplateParam(p));

  const anchor = tasks[0];
  if (!anchor) return { ok: false, error: "insufficient_overdue_tasks" };
  const result = await sendZernioWhatsAppTemplate({
    eventType: "whatsapp_task_overdue_summary",
    operationId: anchor.operationId,
    taskId: anchor.taskId,
    personId: params.personId,
    phoneE164: phone,
    templateName: "deliveryos_resumo_tarefas_atrasadas",
    templateParams,
    supabaseAdmin: admin,
    subjectKind: "person",
    subjectId: params.personId,
  });

  if ("skipped" in result && result.skipped) {
    return { ok: true, skipped: true };
  }
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true };
}

/**
 * Cobrança de atrasadas por pessoa (batch): 1 tarefa → cobrança individual;
 * 2+ → resumo consolidado.
 */
export async function sendPersonOverdueWhatsAppBatch(
  personId: string,
  supabaseAdmin?: SupabaseClient<Database>,
): Promise<{
  ok: boolean;
  skipped?: boolean;
  template?: ZernioTemplateName;
  error?: string;
}> {
  const admin = supabaseAdmin ?? createAdmin();
  const overdue = await listOverdueTasksForPerson(admin, personId);
  const choice = overdueBatchTemplateChoice(overdue.length);
  if (!choice) return { ok: false, error: "no_overdue" };

  if (choice === "deliveryos_cobranca_tarefa") {
    const only = overdue[0];
    if (!only) return { ok: false, error: "no_overdue" };
    const r = await sendTaskChargeWhatsAppToPerson({
      taskId: only.taskId,
      personId,
      supabaseAdmin: admin,
    });
    if (r.skipped) return { ok: true, skipped: true, template: choice };
    if (!r.ok) {
      return {
        ok: false,
        ...(r.error ? { error: r.error } : {}),
        template: choice,
      };
    }
    return { ok: true, template: choice };
  }

  const r = await sendOverdueSummaryWhatsAppToPerson({
    personId,
    tasks: overdue,
    supabaseAdmin: admin,
  });
  if (r.skipped) {
    return { ok: true, skipped: true, template: "deliveryos_resumo_tarefas_atrasadas" };
  }
  if (!r.ok) {
    return {
      ok: false,
      ...(r.error ? { error: r.error } : {}),
      template: "deliveryos_resumo_tarefas_atrasadas",
    };
  }
  return { ok: true, template: "deliveryos_resumo_tarefas_atrasadas" };
}

/** Dispara cobrança batch para cada pessoa com ao menos uma tarefa atrasada. */
export async function sendOverdueWhatsAppBatchForAllAssignees(): Promise<{
  persons: number;
  sent: number;
  skipped: number;
  failed: number;
  errors: string[];
}> {
  const admin = createAdmin();
  const catalog = await getTaskStatusCatalog();
  const today = calendarDateLocalToday();

  const { data: assigneeRows, error } = await admin
    .from("task_assignees")
    .select(
      `
      person_id,
      task:tasks!fk_task_assignees_task_id (
        due_date, status,
        operation:operations!fk_tasks_operation_id ( archived_at )
      )
    `,
    );
  if (error) {
    return { persons: 0, sent: 0, skipped: 0, failed: 0, errors: [error.message] };
  }

  const personIds = new Set<string>();
  for (const row of assigneeRows ?? []) {
    const task = Array.isArray(row.task) ? row.task[0] : row.task;
    if (!task) continue;
    const operation = Array.isArray(task.operation)
      ? task.operation[0]
      : task.operation;
    if (operation?.archived_at) continue;
    const due = calendarDateFromValue(task.due_date);
    if (!due || due >= today) continue;
    if (isDoneStatus(task.status, catalog)) continue;
    personIds.add(row.person_id);
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const personId of personIds) {
    const r = await sendPersonOverdueWhatsAppBatch(personId, admin);
    if (r.skipped) skipped += 1;
    else if (r.ok) sent += 1;
    else {
      failed += 1;
      if (r.error) errors.push(`${personId}: ${r.error}`);
    }
  }

  return { persons: personIds.size, sent, skipped, failed, errors };
}

export async function sendTaskChargeWhatsAppToAllAssignees(
  taskId: string,
): Promise<{ sent: number; skipped: number; failed: number; errors: string[] }> {
  const admin = createAdmin();
  const { data: rows, error } = await admin
    .from("task_assignees")
    .select("person_id")
    .eq("task_id", taskId);
  if (error) {
    return { sent: 0, skipped: 0, failed: 0, errors: [error.message] };
  }
  const personIds = (rows ?? []).map((r) => r.person_id);
  let sent = 0;
  let skipped = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const personId of personIds) {
    const r = await sendTaskChargeWhatsAppToPerson({ taskId, personId, supabaseAdmin: admin });
    if (r.skipped) skipped += 1;
    else if (r.ok) sent += 1;
    else {
      failed += 1;
      if (r.error) errors.push(`${personId}: ${r.error}`);
    }
  }

  return { sent, skipped, failed, errors };
}

export function buildTemplateParamsForTests(
  template: ZernioTemplateName,
  args: {
    firstName: string;
    clientOperation: string;
    title: string;
    dueDate: string | null;
    statusLabel?: string;
    overdueCount?: number;
    overdueListLine?: string;
  },
): string[] {
  const due = formatTaskDueDateForTemplate(args.dueDate);
  if (template === "deliveryos_tarefa_atribuida") {
    return [args.firstName, args.clientOperation, args.title, due];
  }
  if (template === "deliveryos_resumo_tarefas_atrasadas") {
    return [
      args.firstName,
      String(args.overdueCount ?? 0),
      args.overdueListLine ?? "",
    ];
  }
  return [
    args.firstName,
    args.clientOperation,
    args.title,
    due,
    args.statusLabel ?? "Pendente",
  ];
}