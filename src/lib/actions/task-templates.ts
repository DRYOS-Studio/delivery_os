"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, dbErr, err, ok } from "@/lib/actions/_types";
import { requireInternalUserAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import { listTaskAssigneeOptions } from "@/lib/db/queries/persons";
import { assertActiveTaskStatusKey } from "@/lib/tasks/assert-active-task-status";
import {
  applyTaskTemplateToFrente,
  buildApplyPreview,
  templateParentTitles,
} from "@/lib/task-templates/apply-template";
import { finalizeClientIntakeAfterTemplate } from "@/lib/client-intake/finalize-intake";
import {
  applyTaskTemplateSchema,
  previewApplyTaskTemplateSchema,
  taskTemplateItemsPayloadSchema,
  taskTemplateSchema,
} from "@/lib/validators/task-template";

function parseTemplateForm(formData: FormData) {
  return {
    name: ((formData.get("name") as string | null) ?? "").trim(),
    description: ((formData.get("description") as string | null) ?? "").trim(),
    category: ((formData.get("category") as string | null) ?? "").trim(),
    tags: formData.get("tags") as string | null,
  };
}

function mapTemplateDbError(error: { code?: string }) {
  if (error.code === "23505") {
    return err("Já existe um modelo ativo com este nome.", "name_conflict");
  }
  return null;
}

export async function createTaskTemplateAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const guard = await requireInternalUserAction();
  if (!guard.ok) return guard;

  const parsed = taskTemplateSchema.safeParse(parseTemplateForm(formData));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return err(first?.message ?? "Dados inválidos.", "validation_failed");
  }

  const supabase = await createServer();
  const { data, error } = await supabase
    .from("task_templates")
    .insert({
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      category: parsed.data.category ?? null,
      tags: parsed.data.tags ?? null,
      created_by: guard.data.user.id,
    })
    .select("id")
    .single();

  if (error) {
    const mapped = mapTemplateDbError(error);
    if (mapped) return mapped;
    return dbErr(error, "createTaskTemplateAction");
  }
  if (!data) return err("Falha ao criar modelo.", "no_data");

  revalidatePath("/task-templates");
  return ok({ id: data.id });
}

export async function updateTaskTemplateAction(
  id: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const guard = await requireInternalUserAction();
  if (!guard.ok) return guard;

  const parsed = taskTemplateSchema.safeParse(parseTemplateForm(formData));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return err(first?.message ?? "Dados inválidos.", "validation_failed");
  }

  const supabase = await createServer();
  const { error } = await supabase
    .from("task_templates")
    .update({
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      category: parsed.data.category ?? null,
      tags: parsed.data.tags ?? null,
    })
    .eq("id", id);

  if (error) {
    const mapped = mapTemplateDbError(error);
    if (mapped) return mapped;
    return dbErr(error, "updateTaskTemplateAction");
  }

  revalidatePath("/task-templates");
  revalidatePath(`/task-templates/${id}`);
  revalidatePath(`/task-templates/${id}/edit`);
  return ok({ id });
}

export async function archiveTaskTemplateAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const guard = await requireInternalUserAction();
  if (!guard.ok) return guard;

  const supabase = await createServer();
  const { error } = await supabase
    .from("task_templates")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return dbErr(error, "archiveTaskTemplateAction");

  revalidatePath("/task-templates");
  return ok({ id });
}

export async function restoreTaskTemplateAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const guard = await requireInternalUserAction();
  if (!guard.ok) return guard;

  const supabase = await createServer();
  const { error } = await supabase
    .from("task_templates")
    .update({ archived_at: null })
    .eq("id", id);
  if (error) {
    const mapped = mapTemplateDbError(error);
    if (mapped) return mapped;
    return dbErr(error, "restoreTaskTemplateAction");
  }

  revalidatePath("/task-templates");
  return ok({ id });
}

export async function duplicateTaskTemplateAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const guard = await requireInternalUserAction();
  if (!guard.ok) return guard;

  const supabase = await createServer();
  const { data: source, error: srcErr } = await supabase
    .from("task_templates")
    .select("name, description, category, tags")
    .eq("id", id)
    .maybeSingle();
  if (srcErr) return dbErr(srcErr, "duplicateTaskTemplateAction.source");
  if (!source) return err("Modelo não encontrado.", "not_found");

  const { data: newRow, error: insErr } = await supabase
    .from("task_templates")
    .insert({
      name: `${source.name} (cópia)`,
      description: source.description,
      category: source.category,
      tags: source.tags,
      created_by: guard.data.user.id,
    })
    .select("id")
    .single();
  if (insErr) return dbErr(insErr, "duplicateTaskTemplateAction.insert");
  if (!newRow) return err("Falha ao duplicar.", "no_data");

  const { data: items, error: itemsErr } = await supabase
    .from("task_template_items")
    .select(
      "id, parent_item_id, title, description, task_kind, due_offset_days, sort_order, default_status",
    )
    .eq("template_id", id)
    .order("sort_order", { ascending: true });
  if (itemsErr) return dbErr(itemsErr, "duplicateTaskTemplateAction.items");

  const idMap = new Map<string, string>();
  for (const item of items ?? []) {
    if (item.parent_item_id) continue;
    const { data: inserted, error } = await supabase
      .from("task_template_items")
      .insert({
        template_id: newRow.id,
        title: item.title,
        description: item.description,
        task_kind: item.task_kind,
        due_offset_days: item.due_offset_days,
        sort_order: item.sort_order,
        default_status: item.default_status,
      })
      .select("id")
      .single();
    if (error) return dbErr(error, "duplicateTaskTemplateAction.copyParent");
    if (inserted) idMap.set(item.id, inserted.id);
  }
  for (const item of items ?? []) {
    if (!item.parent_item_id) continue;
    const newParent = idMap.get(item.parent_item_id);
    if (!newParent) continue;
    const { error } = await supabase.from("task_template_items").insert({
      template_id: newRow.id,
      parent_item_id: newParent,
      title: item.title,
      description: item.description,
      task_kind: item.task_kind,
      due_offset_days: item.due_offset_days,
      sort_order: item.sort_order,
      default_status: item.default_status,
    });
    if (error) return dbErr(error, "duplicateTaskTemplateAction.copyChild");
  }

  revalidatePath("/task-templates");
  return ok({ id: newRow.id });
}

export async function replaceTaskTemplateItemsAction(
  templateId: string,
  payload: unknown,
): Promise<ActionResult<{ count: number }>> {
  const guard = await requireInternalUserAction();
  if (!guard.ok) return guard;

  const parsed = taskTemplateItemsPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return err(first?.message ?? "Itens inválidos.", "validation_failed");
  }

  const items = parsed.data.items;
  const clientKeyToId = new Map<string, string>();

  const supabase = await createServer();
  for (const item of items) {
    if (item.default_status) {
      const statusErr = await assertActiveTaskStatusKey(supabase, item.default_status);
      if (statusErr) return err(statusErr, "validation_failed");
    }
  }
  const { error: delErr } = await supabase
    .from("task_template_items")
    .delete()
    .eq("template_id", templateId);
  if (delErr) return dbErr(delErr, "replaceTaskTemplateItemsAction.delete");

  for (const item of items.filter((i) => !i.parentClientKey && !i.parent_item_id)) {
    const { data, error } = await supabase
      .from("task_template_items")
      .insert({
        template_id: templateId,
        title: item.title,
        description: item.description ?? null,
        task_kind: item.task_kind,
        due_offset_days: item.due_offset_days,
        sort_order: item.sort_order,
        default_status: item.default_status,
      })
      .select("id")
      .single();
    if (error) return dbErr(error, "replaceTaskTemplateItemsAction.parent");
    if (data && item.clientKey) clientKeyToId.set(item.clientKey, data.id);
  }

  for (const item of items.filter((i) => i.parentClientKey || i.parent_item_id)) {
    const parentId =
      (item.parentClientKey && clientKeyToId.get(item.parentClientKey)) ||
      item.parent_item_id ||
      null;
    if (!parentId) {
      return err("Subtarefa sem tarefa-pai no modelo.", "validation_failed");
    }
    const { error } = await supabase.from("task_template_items").insert({
      template_id: templateId,
      parent_item_id: parentId,
      title: item.title,
      description: item.description ?? null,
      task_kind: item.task_kind,
      due_offset_days: item.due_offset_days,
      sort_order: item.sort_order,
      default_status: item.default_status,
    });
    if (error) return dbErr(error, "replaceTaskTemplateItemsAction.child");
  }

  revalidatePath(`/task-templates/${templateId}`);
  return ok({ count: items.length });
}

export async function listAssigneesForOperationAction(
  operationId: string,
): Promise<ActionResult<{ id: string; name: string }[]>> {
  const guard = await requireInternalUserAction();
  if (!guard.ok) return guard;
  const people = await listTaskAssigneeOptions(operationId);
  return ok(people.map((p) => ({ id: p.id, name: p.name })));
}

export async function previewApplyTaskTemplateAction(
  input: unknown,
): Promise<
  ActionResult<{
    preview: ReturnType<typeof buildApplyPreview>;
    existingRootTasks?: number;
  }>
> {
  const guard = await requireInternalUserAction();
  if (!guard.ok) return guard;

  const parsed = previewApplyTaskTemplateSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return err(first?.message ?? "Parâmetros inválidos.", "validation_failed");
  }

  const supabase = await createServer();
  const { data: items, error } = await supabase
    .from("task_template_items")
    .select(
      "id, parent_item_id, title, description, task_kind, due_offset_days, default_status, sort_order",
    )
    .eq("template_id", parsed.data.template_id)
    .order("sort_order", { ascending: true });
  if (error) return dbErr(error, "previewApplyTaskTemplateAction");
  if (!items?.length) {
    return err("O modelo não tem tarefas para aplicar.", "validation_failed");
  }

  const preview = buildApplyPreview(
    items,
    parsed.data.client_label ?? "",
    parsed.data.base_date,
  );

  if (parsed.data.check_existing_root_tasks) {
    const { count, error: countErr } = await supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("frente_id", parsed.data.frente_id)
      .is("parent_task_id", null)
      .is("area_id", null);
    if (countErr) return dbErr(countErr, "previewApplyTaskTemplateAction.taskCount");
    return ok({ preview, existingRootTasks: count ?? 0 });
  }

  return ok({ preview });
}

export async function applyTaskTemplateAction(
  input: unknown,
): Promise<ActionResult<{ createdTaskIds: string[]; frenteId: string; operationId: string }>> {
  const guard = await requireInternalUserAction();
  if (!guard.ok) return guard;

  const parsed = applyTaskTemplateSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return err(first?.message ?? "Parâmetros inválidos.", "validation_failed");
  }

  const supabase = await createServer();

  let baseDate = parsed.data.base_date;
  if (!baseDate) {
    const { data: opRow, error: opErr } = await supabase
      .from("operations")
      .select("client_id")
      .eq("id", parsed.data.operation_id)
      .maybeSingle();
    if (opErr) return dbErr(opErr, "applyTaskTemplateAction.base_date");
    if (!opRow?.client_id) {
      return err("Operação não encontrada.", "not_found");
    }
    const { data: clientRow, error: clErr } = await supabase
      .from("clients")
      .select("onboarding_d0")
      .eq("id", opRow.client_id)
      .maybeSingle();
    if (clErr) return dbErr(clErr, "applyTaskTemplateAction.base_date");
    if (!clientRow?.onboarding_d0) {
      return err(
        "Informe base_date ou defina o D0 do cliente antes de aplicar o modelo.",
        "validation_failed",
      );
    }
    baseDate = clientRow.onboarding_d0;
  }

  const applyInput = { ...parsed.data, base_date: baseDate };

  const { data: items, error } = await supabase
    .from("task_template_items")
    .select(
      "id, parent_item_id, title, description, task_kind, due_offset_days, default_status, sort_order",
    )
    .eq("template_id", parsed.data.template_id);
  if (error) return dbErr(error, "applyTaskTemplateAction.items");
  if (!items?.length) {
    return err("O modelo não tem tarefas para aplicar.", "validation_failed");
  }

  const clientLabel = parsed.data.client_label ?? "";
  const parentTitles = templateParentTitles(items, clientLabel);
  if (parentTitles.length > 0) {
    const { data: existing, error: existErr } = await supabase
      .from("tasks")
      .select("title")
      .eq("frente_id", parsed.data.frente_id)
      .is("parent_task_id", null)
      .is("area_id", null);
    if (existErr) return dbErr(existErr, "applyTaskTemplateAction.duplicate");
    const existingTitles = new Set(
      (existing ?? []).map((t) => t.title.trim().toLowerCase()),
    );
  const alreadyApplied = parentTitles.some((p) => existingTitles.has(p));
    if (alreadyApplied) {
      return err(
        "Este modelo já foi aplicado nesta Frente (tarefa-mãe do modelo já existe).",
        "state_conflict",
      );
    }
  }

  const result = await applyTaskTemplateToFrente(supabase, applyInput, items);
  if (!result.ok) return result;

  const { frente_id, operation_id } = parsed.data;

  if (parsed.data.finalize_intake) {
    const { data: opRow, error: opErr } = await supabase
      .from("operations")
      .select("client_id")
      .eq("id", operation_id)
      .maybeSingle();
    if (opErr) return dbErr(opErr, "applyTaskTemplateAction.client");
    if (opRow?.client_id) {
      const fin = await finalizeClientIntakeAfterTemplate(
        supabase,
        opRow.client_id,
        baseDate,
      );
      if (fin.error) return dbErr({ message: fin.error }, "applyTaskTemplateAction.intake");
      revalidatePath(`/clients/${opRow.client_id}`);
      revalidatePath(`/clients/${opRow.client_id}/entrada`);
      revalidatePath("/clients/registration-invites");
    }
  }

  revalidatePath(`/operations/${operation_id}/frentes/${frente_id}`);
  revalidatePath(`/operations/${operation_id}`);
  revalidatePath("/tasks");
  revalidatePath("/admin/dashboard");

  return ok({
    createdTaskIds: result.data.createdTaskIds,
    frenteId: frente_id,
    operationId: operation_id,
  });
}