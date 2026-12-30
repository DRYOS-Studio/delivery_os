"use server";

import { revalidatePath } from "next/cache";
import { scheduleTaskWebhookDispatchAfter } from "@/lib/integrations/task-webhooks/schedule-dispatch";
import { type ActionResult, dbErr, err, ok } from "@/lib/actions/_types";
import { requireAdminAction, requireUserAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import { getTask } from "@/lib/db/queries/tasks";
import { getTaskStatusCatalog } from "@/lib/db/queries/task-statuses";
import { activeStatusOptions } from "@/lib/tasks/task-status-catalog";
import {
  notifyTaskAssignedWhatsAppFireAndForget,
} from "@/lib/notifications/task-whatsapp";
import {
  type TaskInput,
  taskSchemaWithStatusKeys,
  taskStatusEnumFromKeys,
} from "@/lib/validators/task";
import { isCalendarDate } from "@/lib/utils/calendar-date";

function parseTags(raw: string | null): string[] | undefined {
  if (!raw) return undefined;
  const parts = raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (parts.length === 0) return undefined;
  return Array.from(new Set(parts));
}

function parseFormData(formData: FormData) {
  return {
    title: ((formData.get("title") as string | null) ?? "").trim(),
    description: ((formData.get("description") as string | null) ?? "").trim(),
    status: ((formData.get("status") as string | null) ?? "todo").trim(),
    area_id: ((formData.get("area_id") as string | null) ?? "").trim(),
    assignee_person_ids: formData
      .getAll("assignee_person_ids")
      .map((v) => String(v).trim())
      .filter((v) => v.length > 0),
    parent_task_id: ((formData.get("parent_task_id") as string | null) ?? "").trim(),
    start_date: ((formData.get("start_date") as string | null) ?? "").trim(),
    due_date: ((formData.get("due_date") as string | null) ?? "").trim(),
    tags: parseTags(formData.get("tags") as string | null),
    quick_win_id: ((formData.get("quick_win_id") as string | null) ?? "").trim(),
    sla_incident_id: ((formData.get("sla_incident_id") as string | null) ?? "").trim(),
    task_kind: ((formData.get("task_kind") as string | null) ?? "general").trim(),
    design_briefing: ((formData.get("design_briefing") as string | null) ?? "").trim(),
    design_copy: ((formData.get("design_copy") as string | null) ?? "").trim(),
    design_format: ((formData.get("design_format") as string | null) ?? "").trim(),
    design_dimensions: ((formData.get("design_dimensions") as string | null) ?? "").trim(),
    design_quantity: ((formData.get("design_quantity") as string | null) ?? "").trim(),
    design_reviewer_id: ((formData.get("design_reviewer_id") as string | null) ?? "").trim(),
  };
}

type ValidTask = TaskInput;

/** Colunas tipadas Geral/Design. Geral grava nulos: nada de briefing solto em tarefa geral. */
function kindColumns(data: ValidTask) {
  const design = data.task_kind === "design";
  return {
    task_kind: data.task_kind,
    design_briefing: design ? (data.design_briefing ?? null) : null,
    design_copy: design ? (data.design_copy ?? null) : null,
    design_format: design ? (data.design_format ?? null) : null,
    design_dimensions: design ? (data.design_dimensions ?? null) : null,
    design_quantity: design ? (data.design_quantity ?? null) : null,
    design_reviewer_id: design ? (data.design_reviewer_id ?? null) : null,
  };
}

async function activeStatusKeys(): Promise<string[]> {
  const catalog = await getTaskStatusCatalog();
  return activeStatusOptions(catalog).map((row) => row.key);
}

async function validate(formData: FormData) {
  const keys = await activeStatusKeys();
  const parsed = taskSchemaWithStatusKeys(keys).safeParse(parseFormData(formData));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const message = first?.message ?? "Dados inválidos.";
    const field = (first?.path[0] as string | undefined) ?? "validation";
    return err(message, `validation_${field}`);
  }
  return ok(parsed.data);
}

/** Substituição atômica no banco: uma falha nunca apaga os responsáveis atuais. */
async function listTaskAssigneeIds(
  supabase: Awaited<ReturnType<typeof createServer>>,
  taskId: string,
): Promise<string[]> {
  const { data } = await supabase
    .from("task_assignees")
    .select("person_id")
    .eq("task_id", taskId);
  if (!Array.isArray(data)) return [];
  return data.map((r) => r.person_id);
}

async function syncAssignees(
  supabase: Awaited<ReturnType<typeof createServer>>,
  taskId: string,
  personIds: string[],
): Promise<{ code?: string; message: string } | null> {
  const { error } = await supabase.rpc("replace_task_assignees", {
    p_task_id: taskId,
    p_person_ids: Array.from(new Set(personIds)),
  });
  return error ?? null;
}

/**
 * Recusa conhecida da `replace_task_assignees` (23514 pessoa fora do cliente,
 * 42501 sem permissão, 22004 lista nula) vira mensagem limpa no toast, sem o
 * prefixo técnico do `dbErr`. Em criação, avisa que a tarefa já foi gravada
 * para o usuário não reenviar e duplicar.
 */
function assigneesErr(
  error: { code?: string; message: string },
  context: string,
  created: boolean,
): ActionResult<never> {
  if (error.code === "23514" || error.code === "42501" || error.code === "22004") {
    return err(
      created
        ? `Tarefa criada, mas o responsável foi recusado: ${error.message} Edite a tarefa para ajustar.`
        : error.message,
      "assignee_rejected",
    );
  }
  return dbErr(error, context);
}

/**
 * Erros do trigger enforce_task_parent vêm com mensagem já amigável (PT). Quando
 * a mensagem é sobre hierarquia, devolve como erro do campo parent_task_id pra UI
 * destacar o select certo; senão cai no dbErr genérico.
 */
function mapTaskError(
  error: { message: string },
  context: string,
): ReturnType<typeof err> | ReturnType<typeof dbErr> {
  const m = error.message.toLowerCase();
  if (
    m.includes("subtarefa") ||
    m.includes("tarefa-pai") ||
    m.includes("tarefa com subtarefas")
  ) {
    return err(error.message, "validation_parent_task_id");
  }
  return dbErr(error, context);
}

// Revalida pela Operação (sempre presente) + Frente quando houver (task de
// área não tem Frente). Evita getFrente(null).
function revalidateForTask(operationId: string, frenteId: string | null) {
  if (frenteId) {
    revalidatePath(`/operations/${operationId}/frentes/${frenteId}`);
  }
  revalidatePath(`/operations/${operationId}`);
  revalidatePath("/admin/dashboard");
  revalidatePath("/tasks");
}

export async function createTaskAction(
  frenteId: string,
  formData: FormData,
): Promise<ActionResult<{ id: string; frenteId: string | null }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;

  const v = await validate(formData);
  if (!v.ok) return v;
  const data = v.data;

  const supabase = await createServer();

  // operation_id é NOT NULL; o trigger deriva da Frente, mas o insert precisa
  // do valor. Busca a Operação da Frente (trigger ainda valida coerência).
  const { data: frenteRow, error: frenteErr } = await supabase
    .from("frentes")
    .select("operation_id")
    .eq("id", frenteId)
    .single();
  if (frenteErr) return dbErr(frenteErr, "createTaskAction.frente");
  if (!frenteRow) return err("Frente não encontrada.", "not_found");

  const { data: row, error } = await supabase
    .from("tasks")
    .insert({
      frente_id: frenteId,
      operation_id: frenteRow.operation_id,
      title: data.title,
      description: data.description ?? null,
      status: data.status,
      parent_task_id: data.parent_task_id ?? null,
      start_date: data.start_date ?? null,
      due_date: data.due_date ?? null,
      tags: data.tags ?? null,
      quick_win_id: data.quick_win_id ?? null,
      sla_incident_id: data.sla_incident_id ?? null,
      ...kindColumns(data),
    })
    .select("id, operation_id")
    .single();
  if (error) return mapTaskError(error, "createTaskAction");
  if (!row) return err("Falha ao criar tarefa.", "no_data");

  const syncError = await syncAssignees(
    supabase,
    row.id,
    data.assignee_person_ids,
  );
  if (syncError) return assigneesErr(syncError, "createTaskAction.assignees", true);

  notifyTaskAssignedWhatsAppFireAndForget(row.id, data.assignee_person_ids);

  revalidateForTask(row.operation_id, frenteId);
  scheduleTaskWebhookDispatchAfter();
  return ok({ id: row.id, frenteId });
}

/**
 * Cria tarefa de ÁREA (transversal à Operação, sem Frente). Visibilidade pela
 * RLS = admin + quem é da área. `area` obrigatória aqui.
 */
export async function createAreaTaskAction(
  operationId: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;

  const v = await validate(formData);
  if (!v.ok) return v;
  const data = v.data;
  if (!data.area_id) return err("Área obrigatória.", "validation_area_id");

  const supabase = await createServer();
  const { data: row, error } = await supabase
    .from("tasks")
    .insert({
      operation_id: operationId,
      frente_id: null,
      area_id: data.area_id,
      title: data.title,
      description: data.description ?? null,
      status: data.status,
      start_date: data.start_date ?? null,
      due_date: data.due_date ?? null,
      tags: data.tags ?? null,
      ...kindColumns(data),
    })
    .select("id")
    .single();
  if (error) return dbErr(error, "createAreaTaskAction");
  if (!row) return err("Falha ao criar tarefa.", "no_data");

  const syncError = await syncAssignees(
    supabase,
    row.id,
    data.assignee_person_ids,
  );
  if (syncError) return assigneesErr(syncError, "createAreaTaskAction.assignees", true);

  notifyTaskAssignedWhatsAppFireAndForget(row.id, data.assignee_person_ids);

  revalidateForTask(operationId, null);
  scheduleTaskWebhookDispatchAfter();
  return ok({ id: row.id });
}

export async function updateTaskAction(
  taskId: string,
  formData: FormData,
): Promise<ActionResult<{ id: string; frenteId: string | null }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;

  const current = await getTask(taskId);
  if (!current) return err("Tarefa não encontrada.", "not_found");

  const v = await validate(formData);
  if (!v.ok) return v;
  const data = v.data;

  const supabase = await createServer();
  const previousAssignees = await listTaskAssigneeIds(supabase, taskId);
  // Formulário sem `task_kind` (ex.: tarefa de área antiga) preserva tipo e briefing atuais.
  const { data: updated, error } = await supabase
    .from("tasks")
    .update({
      title: data.title,
      description: data.description ?? null,
      status: data.status,
      parent_task_id: data.parent_task_id ?? null,
      start_date: data.start_date ?? null,
      due_date: data.due_date ?? null,
      tags: data.tags ?? null,
      quick_win_id: data.quick_win_id ?? null,
      sla_incident_id: data.sla_incident_id ?? null,
      ...(formData.has("task_kind") ? kindColumns(data) : {}),
    })
    .eq("id", taskId)
    .select("id")
    .maybeSingle();
  if (error) return mapTaskError(error, "updateTaskAction");
  if (!updated) {
    return err("A tarefa não foi alterada. Ela pode não estar mais disponível ou você não tem permissão.", "not_updated");
  }

  const syncError = await syncAssignees(
    supabase,
    taskId,
    data.assignee_person_ids,
  );
  if (syncError) return assigneesErr(syncError, "updateTaskAction.assignees", false);

  const newlyAssigned = data.assignee_person_ids.filter(
    (id) => !previousAssignees.includes(id),
  );
  if (newlyAssigned.length > 0) {
    notifyTaskAssignedWhatsAppFireAndForget(taskId, newlyAssigned);
  }

  revalidateForTask(current.operationId, current.frenteId);
  scheduleTaskWebhookDispatchAfter();
  return ok({ id: taskId, frenteId: current.frenteId });
}

export async function changeTaskStatusAction(
  taskId: string,
  newStatus: string,
): Promise<ActionResult<{ id: string }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;

  const keys = await activeStatusKeys();
  const parsed = taskStatusEnumFromKeys(keys).safeParse(newStatus);
  if (!parsed.success) return err("Status inválido.", "validation_status");

  const current = await getTask(taskId);
  if (!current) return err("Tarefa não encontrada.", "not_found");

  const supabase = await createServer();
  const { data: updated, error } = await supabase
    .from("tasks")
    .update({ status: parsed.data })
    .eq("id", taskId)
    .select("id")
    .maybeSingle();
  if (error) return dbErr(error, "changeTaskStatusAction");
  if (!updated) {
    return err(
      "A tarefa não foi alterada. Ela pode não estar mais disponível ou você não tem permissão para movê-la.",
      "not_updated",
    );
  }

  revalidateForTask(current.operationId, current.frenteId);
  scheduleTaskWebhookDispatchAfter();
  return ok({ id: taskId });
}

export async function updateTaskDueDateAction(
  taskId: string,
  dueDate: string | null,
): Promise<ActionResult<{ id: string }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;

  const normalized =
    dueDate === null || dueDate.trim() === "" ? null : dueDate.trim();
  if (normalized !== null && !isCalendarDate(normalized)) {
    return err("Data de prazo inválida.", "validation_due_date");
  }

  const current = await getTask(taskId);
  if (!current) return err("Tarefa não encontrada.", "not_found");

  const supabase = await createServer();
  const { data: updated, error } = await supabase
    .from("tasks")
    .update({ due_date: normalized })
    .eq("id", taskId)
    .select("id")
    .maybeSingle();
  if (error) return dbErr(error, "updateTaskDueDateAction");
  if (!updated) {
    return err(
      "A tarefa não foi alterada. Ela pode não estar mais disponível ou você não tem permissão.",
      "not_updated",
    );
  }

  revalidateForTask(current.operationId, current.frenteId);
  return ok({ id: taskId });
}

export async function updateTaskAssigneesAction(
  taskId: string,
  personIds: string[],
): Promise<ActionResult<{ id: string }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;

  const unique = Array.from(
    new Set(personIds.map((id) => id.trim()).filter((id) => id.length > 0)),
  );

  const current = await getTask(taskId);
  if (!current) return err("Tarefa não encontrada.", "not_found");

  const supabase = await createServer();
  const previousAssignees = await listTaskAssigneeIds(supabase, taskId);
  const syncError = await syncAssignees(supabase, taskId, unique);
  if (syncError) {
    return assigneesErr(syncError, "updateTaskAssigneesAction.assignees", false);
  }

  const newlyAssigned = unique.filter((id) => !previousAssignees.includes(id));
  if (newlyAssigned.length > 0) {
    notifyTaskAssignedWhatsAppFireAndForget(taskId, newlyAssigned);
  }

  revalidateForTask(current.operationId, current.frenteId);
  return ok({ id: taskId });
}

export async function deleteTaskAction(
  taskId: string,
): Promise<ActionResult<{ id: string }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;
  const adminGuard = await requireAdminAction();
  if (!adminGuard.ok) return adminGuard;

  const current = await getTask(taskId);
  if (!current) return err("Tarefa não encontrada.", "not_found");

  const supabase = await createServer();
  const { error } = await supabase.from("tasks").delete().eq("id", taskId);
  if (error) return dbErr(error, "deleteTaskAction");

  revalidateForTask(current.operationId, current.frenteId);
  return ok({ id: taskId });
}
