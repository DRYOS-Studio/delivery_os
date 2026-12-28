import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

type TaskUpdate = Database["public"]["Tables"]["tasks"]["Update"];
import { mcpDeleteTaskSchema, mcpUpdateTaskSchema } from "@/lib/mcp/tool-args/task-update";
import { applyClearable } from "@/lib/mcp/tool-args/clearable";
import {
  mcpRequireAdmin,
  type McpHandlerContext,
  type McpToolResult,
} from "@/lib/mcp/tools/shared";
import { mcpTaskStatusKeySchema, taskSchema } from "@/lib/validators/task";
import { defaultTaskStatusCatalog } from "@/lib/tasks/task-status-catalog";
import { z } from "zod";
import { DESIGN_KEYS, mcpTaskCreateFields, mcpRegisterDesignDeliverySchema } from "@/lib/mcp/tool-args/task-design";
import { createAdmin } from "@/lib/db/client";
import {
  notifyTaskAssignedWhatsAppFireAndForget,
  sendOverdueWhatsAppBatchForAllAssignees,
  sendPersonOverdueWhatsAppBatch,
  sendTaskChargeWhatsAppToAllAssignees,
  sendTaskChargeWhatsAppToPerson,
} from "@/lib/notifications/task-whatsapp";

async function assertActiveTaskStatus(
  supabase: SupabaseClient<Database>,
  key: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("task_status_catalog")
    .select("key, is_active")
    .eq("key", key)
    .maybeSingle();
  if (error) return error.message;
  if (!data) return "Status de tarefa desconhecido.";
  if (!data.is_active) return "Este status está desativado.";
  return null;
}

export async function mcpListTaskStatuses(
  supabase: SupabaseClient<Database>,
): Promise<
  | { ok: true; statuses: Array<Record<string, unknown>> }
  | { ok: false; message: string }
> {
  const { data, error } = await supabase
    .from("task_status_catalog")
    .select(
      "key, label, pill_variant, sort_order, semantic_category, is_system, is_active",
    )
    .order("sort_order", { ascending: true });
  if (error) return { ok: false, message: error.message };
  return { ok: true, statuses: data ?? [] };
}

export async function mcpRegisterDesignDeliveryVersion(supabase: SupabaseClient<Database>, rawArgs: Record<string, unknown>): Promise<{ ok: true; version_id: string } | { ok: false; message: string }> {
  const parsed = mcpRegisterDesignDeliverySchema.safeParse(rawArgs);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Entrega inválida." };
  const a = parsed.data;
  const { data, error } = await supabase.rpc("register_design_delivery_version", {
    p_task_id: a.task_id, p_delivery_url: a.delivery_url ?? null,
    p_delivery_description: a.delivery_description ?? null, p_note: a.note ?? null,
  });
  if (error) return { ok: false, message: error.message };
  if (!data) return { ok: false, message: "Versão não registrada." };
  return { ok: true, version_id: data };
}

const TASK_SELECT = `
  id, frente_id, operation_id, area_id, title, description, status, parent_task_id,
  start_date, due_date, tags, quick_win_id, sla_incident_id, created_at, updated_at, completed_at,
  task_kind, design_briefing, design_copy, design_format, design_dimensions, design_quantity,
  design_reviewer_id, design_approved_version_id, design_approved_by, design_approved_at,
  operation:operations!fk_tasks_operation_id (
    id, name, status,
    client:clients!fk_operations_client_id ( id, name, slug )
  ),
  assignees:task_assignees ( person_id, person:persons!fk_task_assignees_person_id ( id, name, kind ) )
`;

const designTaskSnapshot = z.object({
  id: z.string().uuid(), frente_id: z.string().uuid().nullable(), operation_id: z.string().uuid(), area_id: z.string().uuid().nullable(),
  title: z.string(),
  description: z.string().nullable(),
  status: mcpTaskStatusKeySchema.refine((key) =>
    defaultTaskStatusCatalog().some((row) => row.key === key),
  ),
  parent_task_id: z.string().uuid().nullable(),
  start_date: z.string().nullable(), due_date: z.string().nullable(), tags: z.array(z.string()).nullable(),
  quick_win_id: z.string().uuid().nullable(), sla_incident_id: z.string().uuid().nullable(),
  created_at: z.string(), updated_at: z.string(), completed_at: z.string().nullable(), task_kind: z.literal("design"),
  design_briefing: z.string(), design_copy: z.string(), design_format: z.string(), design_dimensions: z.string(),
  design_quantity: z.number().int().positive(), design_reviewer_id: z.string().uuid(),
  design_approved_version_id: z.string().uuid().nullable(), design_approved_by: z.string().uuid().nullable(), design_approved_at: z.string().nullable(),
});

async function withDeliverySummaries<T extends { id: string; task_kind: string; operation_id: string; frente_id: string | null; area_id: string | null }>(supabase: SupabaseClient<Database>, tasks: T[]) {
  const ids = tasks.filter(t => t.task_kind === "design").map(t => t.id);
  type Summary = Database["public"]["Functions"]["get_design_delivery_summaries"]["Returns"][number];
  const summaries = new Map<string, Summary & { snapshot: z.infer<typeof designTaskSnapshot> }>();
  const retry = { ok: false as const, message: "Não foi possível ler a revisão atual; consulte a tarefa novamente." };
  if (ids.length) {
    const { data, error } = await supabase.rpc("get_design_delivery_summaries", { p_task_ids: ids });
    if (error) return { ok: false as const, message: error.message };
    for (const summary of data ?? []) {
      const task = tasks.find(t => t.id === summary.task_id);
      const parsed = designTaskSnapshot.safeParse(summary.task_snapshot);
      if (!task || task.task_kind !== "design" || !parsed.success || parsed.data.id !== task.id
          || parsed.data.operation_id !== task.operation_id || parsed.data.frente_id !== task.frente_id
          || parsed.data.area_id !== task.area_id || summaries.has(task.id)) return retry;
      summaries.set(task.id, { ...summary, snapshot: parsed.data });
    }
    if (ids.some(id => !summaries.has(id))) return retry;
  }
  // All exposed task columns and review/version come from one SQL snapshot.
  // Nested operation/assignees remain from the first read; scope changes fail closed above.
  return { ok: true as const, tasks: tasks.map(t => {
    const summary = summaries.get(t.id);
    return { ...t, ...summary?.snapshot,
      current_delivery_version: summary?.current_delivery_version ?? null,
      review: summary?.review ?? null,
    };
  }) };
}

const listArgs = z.object({
  limit: z.number().int().min(1).max(50).optional(),
  offset: z.number().int().min(0).max(10000).optional(),
  operation_id: z.string().uuid().optional(),
  client_id: z.string().uuid().optional(),
  frente_id: z.string().uuid().optional(),
  status: z.array(mcpTaskStatusKeySchema).max(20).optional(),
  assignee_person_id: z.string().uuid().optional(),
  /** Quando true, só tarefas de área (area_id NOT NULL). Quando false, só entrega. Omitir = ambas (RLS). */
  area_tasks_only: z.boolean().optional(),
});

export async function mcpListTasks(
  supabase: SupabaseClient<Database>,
  rawArgs: Record<string, unknown>,
): Promise<{ ok: true; tasks: unknown[] } | { ok: false; message: string }> {
  const parsed = listArgs.safeParse(rawArgs);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos." };
  }
  const a = parsed.data;
  const limit = a.limit ?? 20;
  const offset = a.offset ?? 0;

  let opFilterIds: string[] | undefined;
  if (a.client_id) {
    const { data: ops, error: opErr } = await supabase
      .from("operations")
      .select("id")
      .eq("client_id", a.client_id);
    if (opErr) return { ok: false, message: opErr.message };
    opFilterIds = (ops ?? []).map((o) => o.id);
    if (opFilterIds.length === 0) return { ok: true, tasks: [] };
  }

  let taskIdFilter: string[] | undefined;
  if (a.assignee_person_id) {
    const { data: tas, error: taErr } = await supabase
      .from("task_assignees")
      .select("task_id")
      .eq("person_id", a.assignee_person_id);
    if (taErr) return { ok: false, message: taErr.message };
    taskIdFilter = [...new Set((tas ?? []).map((t) => t.task_id))];
    if (taskIdFilter.length === 0) return { ok: true, tasks: [] };
  }

  let q = supabase
    .from("tasks")
    .select(TASK_SELECT)
    .order("updated_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (a.operation_id) q = q.eq("operation_id", a.operation_id);
  if (a.frente_id) q = q.eq("frente_id", a.frente_id);
  if (opFilterIds) q = q.in("operation_id", opFilterIds);
  if (taskIdFilter) q = q.in("id", taskIdFilter);
  if (a.status && a.status.length > 0) q = q.in("status", a.status);
  if (a.area_tasks_only === true) q = q.not("area_id", "is", null);
  if (a.area_tasks_only === false) q = q.is("area_id", null);

  const { data, error } = await q;
  if (error) return { ok: false, message: error.message };
  return withDeliverySummaries(supabase, data ?? []);
}

const getArgs = z.object({ task_id: z.string().uuid() });

export async function mcpGetTask(
  supabase: SupabaseClient<Database>,
  rawArgs: Record<string, unknown>,
): Promise<{ ok: true; task: unknown } | { ok: false; message: string; notFound?: boolean }> {
  const parsed = getArgs.safeParse(rawArgs);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "task_id inválido." };
  }
  const { data, error } = await supabase
    .from("tasks")
    .select(TASK_SELECT)
    .eq("id", parsed.data.task_id)
    .maybeSingle();
  if (error) return { ok: false, message: error.message };
  if (!data) return { ok: false, message: "Tarefa não encontrada ou sem acesso.", notFound: true };
  const result = await withDeliverySummaries(supabase, [data]);
  return result.ok ? { ok: true, task: result.tasks[0] } : result;
}

/** Mesmo contrato do app: geral grava nulos; design grava os campos tipados (o banco valida revisor). */
function mcpKindColumns(data: z.infer<typeof mcpTaskCreateFields>) {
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

async function syncAssignees(
  supabase: SupabaseClient<Database>,
  taskId: string,
  personIds: string[],
): Promise<SyncAssigneesFailure | null> {
  const { error } = await supabase.rpc("replace_task_assignees", {
    p_task_id: taskId,
    p_person_ids: Array.from(new Set(personIds)),
  });
  if (!error) return null;
  const code = typeof error.code === "string" ? error.code : null;
  return { code, deadlock: code === "40P01", message: error.message };
}

/** Resposta pública fixa para deadlock (40P01): sem detalhe interno, sem retry. */
export const ASSIGNEES_DEADLOCK_PUBLIC_MESSAGE =
  "Não foi possível atualizar os responsáveis agora. Tente novamente.";

/** Deadlock (40P01) na criação: a tarefa já foi gravada; informa só o id (sem detalhe interno) para não recriar. */
function createAssigneesDeadlockMessage(taskId: string): string {
  return `Tarefa criada (id ${taskId}), mas não foi possível definir os responsáveis agora. Use update_task para ajustar; não recrie a tarefa.`;
}

type SyncAssigneesFailure = { code: string | null; deadlock: boolean; message: string };

const createDeliveryArgs = z
  .object({
    frente_id: z.string().uuid(),
    idempotency_key: z.string().min(8).max(200).optional(),
  })
  .and(mcpTaskCreateFields)
  .refine(
    (d) => !d.start_date || !d.due_date || d.start_date <= d.due_date,
    { message: "A data de início não pode ser depois do prazo.", path: ["start_date"] },
  )
  .refine(
    (d) =>
      d.task_kind !== "design" ||
      Boolean(
        d.design_briefing?.trim() &&
          d.design_copy?.trim() &&
          d.design_format?.trim() &&
          d.design_dimensions?.trim() &&
          d.design_quantity &&
          d.design_reviewer_id,
      ),
    {
      message:
        "Preencha briefing, texto aprovado, formato, dimensões, quantidade e revisor do Design.",
      path: ["task_kind"],
    },
  );

export async function mcpCreateDeliveryTask(
  supabase: SupabaseClient<Database>,
  rawArgs: Record<string, unknown>,
): Promise<
  { ok: true; id: string; operation_id: string } | { ok: false; message: string }
> {
  const parsed = createDeliveryArgs.safeParse(rawArgs);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const { idempotency_key: _ik, ...data } = parsed.data;
  void _ik;

  const statusErr = await assertActiveTaskStatus(supabase, data.status);
  if (statusErr) return { ok: false, message: statusErr };

  const { data: frenteRow, error: frenteErr } = await supabase
    .from("frentes")
    .select("operation_id")
    .eq("id", data.frente_id)
    .maybeSingle();
  if (frenteErr) return { ok: false, message: frenteErr.message };
  if (!frenteRow) return { ok: false, message: "Frente não encontrada." };

  if (data.area_id) {
    return { ok: false, message: "Tarefa de entrega não deve ter area_id." };
  }

  const { data: row, error } = await supabase
    .from("tasks")
    .insert({
      frente_id: data.frente_id,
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
      ...mcpKindColumns(data),
    })
    .select("id, operation_id")
    .single();
  if (error) return { ok: false, message: error.message };
  if (!row) return { ok: false, message: "Falha ao criar." };

  const syncErr = await syncAssignees(supabase, row.id, data.assignee_person_ids);
  if (syncErr) {
    if (syncErr.deadlock) return { ok: false, message: createAssigneesDeadlockMessage(row.id) };
    return {
      ok: false,
      message: `Tarefa criada (id ${row.id}), mas o responsável foi recusado: ${syncErr.message} Use update_task para ajustar; não recrie a tarefa.`,
    };
  }

  notifyTaskAssignedWhatsAppFireAndForget(row.id, data.assignee_person_ids);

  return { ok: true, id: row.id, operation_id: row.operation_id };
}

const createAreaArgs = z
  .object({
    operation_id: z.string().uuid(),
    idempotency_key: z.string().min(8).max(200).optional(),
  })
  .and(mcpTaskCreateFields)
  .refine(
    (d) => !d.start_date || !d.due_date || d.start_date <= d.due_date,
    { message: "A data de início não pode ser depois do prazo.", path: ["start_date"] },
  )
  .refine(
    (d) =>
      d.task_kind !== "design" ||
      Boolean(
        d.design_briefing?.trim() &&
          d.design_copy?.trim() &&
          d.design_format?.trim() &&
          d.design_dimensions?.trim() &&
          d.design_quantity &&
          d.design_reviewer_id,
      ),
    {
      message:
        "Preencha briefing, texto aprovado, formato, dimensões, quantidade e revisor do Design.",
      path: ["task_kind"],
    },
  )
  .refine((d) => Boolean(d.area_id), { message: "area_id obrigatório.", path: ["area_id"] });

export async function mcpCreateAreaTask(
  supabase: SupabaseClient<Database>,
  rawArgs: Record<string, unknown>,
): Promise<
  { ok: true; id: string; operation_id: string } | { ok: false; message: string }
> {
  const parsed = createAreaArgs.safeParse(rawArgs);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const { idempotency_key: _ik, operation_id, ...data } = parsed.data;
  void _ik;
  const statusErr = await assertActiveTaskStatus(supabase, data.status);
  if (statusErr) return { ok: false, message: statusErr };
  if (data.area_id) {
    // XOR: entrega vs área — já validado
  }
  const { data: row, error } = await supabase
    .from("tasks")
    .insert({
      operation_id,
      frente_id: null,
      area_id: data.area_id!,
      title: data.title,
      description: data.description ?? null,
      status: data.status,
      start_date: data.start_date ?? null,
      due_date: data.due_date ?? null,
      tags: data.tags ?? null,
      ...mcpKindColumns(data),
    })
    .select("id, operation_id")
    .single();
  if (error) return { ok: false, message: error.message };
  if (!row) return { ok: false, message: "Falha ao criar." };
  const syncErr = await syncAssignees(supabase, row.id, data.assignee_person_ids);
  if (syncErr) {
    if (syncErr.deadlock) return { ok: false, message: createAssigneesDeadlockMessage(row.id) };
    return {
      ok: false,
      message: `Tarefa criada (id ${row.id}), mas o responsável foi recusado: ${syncErr.message} Use update_task para ajustar; não recrie a tarefa.`,
    };
  }
  notifyTaskAssignedWhatsAppFireAndForget(row.id, data.assignee_person_ids);
  return { ok: true, id: row.id, operation_id: row.operation_id };
}

export async function mcpUpdateTask(
  supabase: SupabaseClient<Database>,
  rawArgs: Record<string, unknown>,
): Promise<{ ok: true; id: string } | { ok: false; message: string; notFound?: boolean }> {
  const parsed = mcpUpdateTaskSchema.safeParse(rawArgs);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const message =
      issue?.code === "unrecognized_keys"
        ? `Campo desconhecido: ${issue.keys.join(", ")}.`
        : (issue?.message ?? "Dados inválidos.");
    return { ok: false, message };
  }
  const { task_id: taskId, idempotency_key: _ik, assignee_person_ids, frente_id, ...rest } =
    parsed.data;
  void _ik;

  const { data: existing, error: exErr } = await supabase
    .from("tasks")
    .select("id, area_id, frente_id, operation_id, parent_task_id, task_kind, title, status, design_briefing, design_copy, design_format, design_dimensions, design_quantity, design_reviewer_id")
    .eq("id", taskId)
    .maybeSingle();
  if (exErr) return { ok: false, message: exErr.message };
  if (!existing) return { ok: false, message: "Tarefa não encontrada.", notFound: true };

  const patch: TaskUpdate = {};
  const kind = rest.task_kind ?? existing.task_kind;
  if (existing.task_kind === "general" && kind === "design" && rest.status === undefined
      && (existing.status === "done" || existing.status === "review")) {
    return { ok: false, message: "Para converter Geral em Design, informe um status inicial explícito: todo ou doing; revisão e conclusão exigem o fluxo de Design." };
  }
  if (kind === "design" && (rest.status === "done" || rest.status === "review")) {
    return { ok: false, message: rest.status === "done"
      ? "Design só conclui pela aprovação do revisor designado ou admin na bancada."
      : "Use change_task_status com review para enviar a versão atual à revisão; edite os campos separadamente." };
  }
  const designChanged = rest.task_kind !== undefined || DESIGN_KEYS.some(k => rest[k] !== undefined);
  if (designChanged) {
    if (kind !== "design" && DESIGN_KEYS.some(k => rest[k] !== undefined)) {
      return { ok: false, message: "Campos design_* exigem task_kind design; não são descartados em tarefa Geral." };
    }
    if (kind === "design") {
      const merged = taskSchema.safeParse({ ...existing, ...rest, task_kind: kind });
      if (!merged.success) return { ok: false, message: merged.error.issues[0]?.message ?? "Design incompleto." };
      if (DESIGN_KEYS.some(k => rest[k] === null)) return { ok: false, message: "Não é possível limpar campo obrigatório de Design." };
      if (rest.design_briefing !== undefined) patch.design_briefing = rest.design_briefing;
      if (rest.design_copy !== undefined) patch.design_copy = rest.design_copy;
      if (rest.design_format !== undefined) patch.design_format = rest.design_format;
      if (rest.design_dimensions !== undefined) patch.design_dimensions = rest.design_dimensions;
      if (rest.design_quantity !== undefined) patch.design_quantity = rest.design_quantity;
      if (rest.design_reviewer_id !== undefined) patch.design_reviewer_id = rest.design_reviewer_id;
    }
    if (rest.task_kind !== undefined) {
      patch.task_kind = rest.task_kind;
      if (kind === "general" && existing.task_kind === "design") Object.assign(patch, mcpKindColumns(taskSchema.parse({ title: existing.title, status: existing.status, task_kind: "general" })));
    }
  }
  if (rest.title !== undefined) patch.title = rest.title;
  if (rest.status !== undefined) {
    const statusErr = await assertActiveTaskStatus(supabase, rest.status);
    if (statusErr) return { ok: false, message: statusErr };
    patch.status = rest.status;
  }
  if (rest.area_id !== undefined) patch.area_id = rest.area_id;
  applyClearable(patch, "description", rest.description);
  applyClearable(patch, "parent_task_id", rest.parent_task_id);
  applyClearable(patch, "start_date", rest.start_date);
  applyClearable(patch, "due_date", rest.due_date);
  applyClearable(patch, "tags", rest.tags);
  applyClearable(patch, "quick_win_id", rest.quick_win_id);
  applyClearable(patch, "sla_incident_id", rest.sla_incident_id);

  if (frente_id !== undefined) {
    if (existing.area_id !== null) {
      return {
        ok: false,
        message: "Tarefa de área não pode mudar de frente (use tarefa de entrega).",
      };
    }
    if (frente_id === existing.frente_id) {
      // no-op: já na frente
    } else {
      const { data: frenteRow, error: frenteErr } = await supabase
        .from("frentes")
        .select("id, operation_id")
        .eq("id", frente_id)
        .maybeSingle();
      if (frenteErr) return { ok: false, message: frenteErr.message };
      if (!frenteRow) return { ok: false, message: "Frente não encontrada ou sem acesso." };
      if (frenteRow.operation_id !== existing.operation_id) {
        return {
          ok: false,
          message: "A frente destino precisa pertencer à mesma operação da tarefa.",
        };
      }
      if (existing.parent_task_id) {
        const { data: parent, error: parentErr } = await supabase
          .from("tasks")
          .select("frente_id")
          .eq("id", existing.parent_task_id)
          .maybeSingle();
        if (parentErr) return { ok: false, message: parentErr.message };
        if (!parent) {
          return { ok: false, message: "Tarefa-pai não encontrada." };
        }
        if (parent.frente_id !== frente_id) {
          return {
            ok: false,
            message: "Subtarefa precisa permanecer na mesma frente da tarefa-pai.",
          };
        }
      }
      patch.frente_id = frente_id;
      patch.operation_id = frenteRow.operation_id;
    }
  }

  const movedFrenteId =
    patch.frente_id !== undefined && patch.frente_id !== null ? patch.frente_id : null;
  const movedOperationId =
    movedFrenteId !== null && patch.operation_id !== undefined ? patch.operation_id : null;

  if (Object.keys(patch).length > 0) {
    const { data: written, error } = await supabase.from("tasks").update(patch).eq("id", taskId).select("id").maybeSingle();
    if (error) return { ok: false, message: error.message };
    if (!written) return { ok: false, message: "Tarefa não encontrada ou sem permissão para editar.", notFound: true };
    if (movedFrenteId !== null && movedOperationId !== null) {
      const { error: childErr } = await supabase
        .from("tasks")
        .update({ frente_id: movedFrenteId, operation_id: movedOperationId })
        .eq("parent_task_id", taskId);
      if (childErr) return { ok: false, message: childErr.message };
    }
  }

  if (assignee_person_ids !== undefined) {
    const { data: prevRows } = await supabase
      .from("task_assignees")
      .select("person_id")
      .eq("task_id", taskId);
    const previousAssignees = Array.isArray(prevRows)
      ? prevRows.map((r) => r.person_id)
      : [];
    const ids = assignee_person_ids === null ? [] : assignee_person_ids;
    const syncErr = await syncAssignees(supabase, taskId, ids);
    if (syncErr) {
      return {
        ok: false,
        message: syncErr.deadlock ? ASSIGNEES_DEADLOCK_PUBLIC_MESSAGE : syncErr.message,
      };
    }
    const newlyAssigned = ids.filter((id) => !previousAssignees.includes(id));
    if (newlyAssigned.length > 0) {
      notifyTaskAssignedWhatsAppFireAndForget(taskId, newlyAssigned);
    }
  }

  if (
    Object.keys(patch).length === 0 &&
    assignee_person_ids === undefined
  ) {
    return { ok: false, message: "Nenhum campo para atualizar." };
  }

  return { ok: true, id: taskId };
}

export async function mcpDeleteTask(
  ctx: McpHandlerContext,
  rawArgs: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;

  const parsed = mcpDeleteTaskSchema.safeParse(rawArgs);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const message =
      issue?.code === "unrecognized_keys"
        ? `Campo desconhecido: ${issue.keys.join(", ")}.`
        : (issue?.message ?? "Dados inválidos.");
    return { ok: false, message };
  }
  void parsed.data.idempotency_key;

  const taskId = parsed.data.task_id;
  const { data: existing, error: exErr } = await ctx.supabase
    .from("tasks")
    .select("id")
    .eq("id", taskId)
    .maybeSingle();
  if (exErr) return { ok: false, message: exErr.message };
  if (!existing) {
    return { ok: false, message: "Tarefa não encontrada.", notFound: true };
  }

  const { error: delErr } = await ctx.supabase.from("tasks").delete().eq("id", taskId);
  if (delErr) {
    if (delErr.code === "42501" || delErr.message.includes("violates row-level security")) {
      return { ok: false, message: "Sem permissão para excluir esta tarefa.", forbidden: true };
    }
    return { ok: false, message: delErr.message };
  }

  return { ok: true, data: { id: taskId } };
}

const statusArgs = z.object({
  task_id: z.string().uuid(),
  status: mcpTaskStatusKeySchema,
  idempotency_key: z.string().min(8).max(200).optional(),
});

export async function mcpChangeTaskStatus(
  supabase: SupabaseClient<Database>,
  rawArgs: Record<string, unknown>,
): Promise<{ ok: true; id: string } | { ok: false; message: string; notFound?: boolean }> {
  const parsed = statusArgs.safeParse(rawArgs);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const { data: task, error: readError } = await supabase.from("tasks").select("task_kind").eq("id", parsed.data.task_id).maybeSingle();
  if (readError) return { ok: false, message: readError.message };
  if (!task) return { ok: false, message: "Tarefa não encontrada ou sem acesso.", notFound: true };
  const statusErr = await assertActiveTaskStatus(supabase, parsed.data.status);
  if (statusErr) return { ok: false, message: statusErr };
  if (task.task_kind === "design") {
    if (parsed.data.status === "done") return { ok: false, message: "Design só conclui pela aprovação do revisor designado ou admin na bancada." };
    if (parsed.data.status === "review") {
      const { data: version, error: submitError } = await supabase.rpc("submit_design_review", { p_task_id: parsed.data.task_id });
      if (submitError) return { ok: false, message: submitError.message };
      if (!version) return { ok: false, message: "Não foi possível enviar a versão à revisão." };
      return { ok: true, id: parsed.data.task_id };
    }
  }
  const { data: updated, error } = await supabase
    .from("tasks")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.task_id)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, message: error.message };
  if (!updated) return { ok: false, message: "Tarefa não encontrada.", notFound: true };
  return { ok: true, id: parsed.data.task_id };
}

const commentArgs = z.object({
  task_id: z.string().uuid(),
  body: z.string().trim().min(1).max(8000),
  idempotency_key: z.string().min(8).max(200).optional(),
});

export async function mcpAddTaskComment(
  supabase: SupabaseClient<Database>,
  rawArgs: Record<string, unknown>,
  userId: string,
): Promise<{ ok: true; id: string } | { ok: false; message: string; notFound?: boolean }> {
  const parsed = commentArgs.safeParse(rawArgs);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  void parsed.data.idempotency_key;
  const { data: row, error } = await supabase
    .from("task_comments")
    .insert({
      task_id: parsed.data.task_id,
      body: parsed.data.body,
      author_profile_id: userId,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "42501" || error.message.includes("violates row-level security")) {
      return { ok: false, message: "Sem acesso à tarefa.", notFound: true };
    }
    return { ok: false, message: error.message };
  }
  if (!row) return { ok: false, message: "Falha ao comentar." };
  return { ok: true, id: row.id };
}

const chargeArgs = z.object({
  task_id: z.string().uuid(),
  assignee_person_id: z.string().uuid().optional(),
  idempotency_key: z.string().min(8).max(200).optional(),
});

export async function mcpSendTaskWhatsAppCharge(
  rawArgs: Record<string, unknown>,
): Promise<
  | { ok: true; sent: number; skipped: number; failed: number }
  | { ok: false; message: string; notFound?: boolean }
> {
  const parsed = chargeArgs.safeParse(rawArgs);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  void parsed.data.idempotency_key;
  const { task_id: taskId, assignee_person_id: personId } = parsed.data;

  const admin = createAdmin();
  const { data: task, error } = await admin
    .from("tasks")
    .select("id")
    .eq("id", taskId)
    .maybeSingle();
  if (error) return { ok: false, message: error.message };
  if (!task) return { ok: false, message: "Tarefa não encontrada.", notFound: true };

  if (personId) {
    const r = await sendTaskChargeWhatsAppToPerson({
      taskId,
      personId,
      supabaseAdmin: admin,
    });
    if (r.skipped) return { ok: true, sent: 0, skipped: 1, failed: 0 };
    if (!r.ok) {
      return {
        ok: false,
        message:
          r.error === "no_whatsapp"
            ? "Responsável sem WhatsApp."
            : "Falha ao enviar cobrança.",
      };
    }
    return { ok: true, sent: 1, skipped: 0, failed: 0 };
  }

  const batch = await sendTaskChargeWhatsAppToAllAssignees(taskId);
  return {
    ok: true,
    sent: batch.sent,
    skipped: batch.skipped,
    failed: batch.failed,
  };
}

const personOverdueChargeArgs = z.object({
  person_id: z.string().uuid(),
  idempotency_key: z.string().min(8).max(200).optional(),
});

export async function mcpSendPersonOverdueWhatsAppCharge(
  rawArgs: Record<string, unknown>,
): Promise<
  | { ok: true; template: string | undefined; skipped?: boolean }
  | { ok: false; message: string; notFound?: boolean }
> {
  const parsed = personOverdueChargeArgs.safeParse(rawArgs);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  void parsed.data.idempotency_key;
  const r = await sendPersonOverdueWhatsAppBatch(parsed.data.person_id);
  if (r.skipped) {
    return { ok: true, template: r.template, skipped: true };
  }
  if (!r.ok) {
    const msg =
      r.error === "no_overdue"
        ? "Nenhuma tarefa atrasada para esta pessoa."
        : r.error === "no_whatsapp"
          ? "Pessoa sem WhatsApp."
          : "Falha ao enviar.";
    return { ok: false, message: msg };
  }
  return { ok: true, template: r.template };
}

const allOverdueChargeArgs = z.object({
  idempotency_key: z.string().min(8).max(200).optional(),
});

export async function mcpSendAllOverdueWhatsAppCharges(
  rawArgs: Record<string, unknown>,
): Promise<
  | {
      ok: true;
      persons: number;
      sent: number;
      skipped: number;
      failed: number;
    }
  | { ok: false; message: string }
> {
  const parsed = allOverdueChargeArgs.safeParse(rawArgs);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  void parsed.data.idempotency_key;
  const batch = await sendOverdueWhatsAppBatchForAllAssignees();
  return {
    ok: true,
    persons: batch.persons,
    sent: batch.sent,
    skipped: batch.skipped,
    failed: batch.failed,
  };
}
