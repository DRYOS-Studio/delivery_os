import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import {
  applyTemplatePlaceholders,
  dueDateFromD0,
} from "@/lib/task-templates/placeholders";
import type { ApplyTaskTemplateInput } from "@/lib/validators/task-template";
import { dbErr, err, ok, type ActionResult } from "@/lib/actions/_types";
import { assertActiveTaskStatusKey } from "@/lib/tasks/assert-active-task-status";

type ItemRow = {
  id: string;
  parent_item_id: string | null;
  title: string;
  description: string | null;
  task_kind: string;
  due_offset_days: number | null;
  default_status: string | null;
  sort_order: number;
};

export type ApplyPreviewRow = {
  itemId: string;
  parentItemId: string | null;
  title: string;
  description: string | null;
  dueDate: string | null;
  status: string;
  taskKind: string;
  isSubtask: boolean;
};

export function templateParentTitles(
  items: ItemRow[],
  clientLabel: string,
): string[] {
  return items
    .filter((i) => !i.parent_item_id)
    .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))
    .map((i) => applyTemplatePlaceholders(i.title, clientLabel).trim().toLowerCase());
}

export function buildApplyPreview(
  items: ItemRow[],
  clientLabel: string,
  baseDate: string,
): ApplyPreviewRow[] {
  const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
  return sorted.map((item) => {
    const title = applyTemplatePlaceholders(item.title, clientLabel);
    const description = item.description
      ? applyTemplatePlaceholders(item.description, clientLabel)
      : null;
    const dueDate =
      item.due_offset_days != null
        ? dueDateFromD0(baseDate, item.due_offset_days)
        : null;
    return {
      itemId: item.id,
      parentItemId: item.parent_item_id,
      title,
      description,
      dueDate,
      status: item.default_status ?? "todo",
      taskKind: item.task_kind,
      isSubtask: item.parent_item_id != null,
    };
  });
}

async function syncAssignees(
  supabase: SupabaseClient<Database>,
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
 * Cria tarefas na Frente a partir do preview confirmado, preservando hierarquia.
 */
export async function applyTaskTemplateToFrente(
  supabase: SupabaseClient<Database>,
  input: ApplyTaskTemplateInput,
  templateItems: ItemRow[],
): Promise<ActionResult<{ createdTaskIds: string[] }>> {
  if (!input.base_date) {
    return err("Data base (D0) obrigatória.", "validation_failed");
  }
  const baseDate = input.base_date;

  const itemIds = new Set(templateItems.map((i) => i.id));
  for (const row of input.items) {
    if (!itemIds.has(row.item_id)) {
      return err("Preview desatualizado: item do modelo não encontrado.", "validation_failed");
    }
  }

  const { data: frente, error: frenteErr } = await supabase
    .from("frentes")
    .select("id, operation_id, archived_at")
    .eq("id", input.frente_id)
    .maybeSingle();
  if (frenteErr) return dbErr(frenteErr, "applyTaskTemplate.frente");
  if (!frente || frente.archived_at) return err("Frente não encontrada.", "not_found");
  if (frente.operation_id !== input.operation_id) {
    return err("Frente não pertence à operação selecionada.", "validation_failed");
  }

  const previewById = new Map(
    buildApplyPreview(templateItems, input.client_label ?? "", baseDate).map(
      (p) => [p.itemId, p],
    ),
  );

  const overrideById = new Map(input.items.map((i) => [i.item_id, i]));

  const parents = templateItems
    .filter((i) => !i.parent_item_id)
    .sort((a, b) => a.sort_order - b.sort_order);
  const childrenByParent = new Map<string, ItemRow[]>();
  for (const item of templateItems) {
    if (!item.parent_item_id) continue;
    const list = childrenByParent.get(item.parent_item_id) ?? [];
    list.push(item);
    childrenByParent.set(item.parent_item_id, list);
  }
  for (const list of childrenByParent.values()) {
    list.sort((a, b) => a.sort_order - b.sort_order);
  }

  const createdTaskIds: string[] = [];
  const itemToTask = new Map<string, string>();

  const insertOne = async (
    item: ItemRow,
    parentTaskId: string | null,
  ): Promise<ActionResult<{ id: string }>> => {
    const base = previewById.get(item.id);
    const over = overrideById.get(item.id);
    if (!base || !over) {
      return err("Item do modelo ausente no preview.", "validation_failed");
    }
    if (item.task_kind === "design") {
      return err(
        "Modelos com tarefas Design ainda não podem ser aplicados automaticamente.",
        "validation_failed",
      );
    }

    const title = over.title.trim();
    const description = over.description ?? base.description;
    const due_date = over.due_date ?? base.dueDate;
    const status = over.status ?? base.status;

    const statusErr = await assertActiveTaskStatusKey(supabase, status);
    if (statusErr) {
      return err(statusErr, "validation_failed");
    }

    const { data: row, error } = await supabase
      .from("tasks")
      .insert({
        frente_id: input.frente_id,
        operation_id: input.operation_id,
        title,
        description,
        status,
        parent_task_id: parentTaskId,
        due_date,
        task_kind: "general",
      })
      .select("id")
      .single();
    if (error) {
      const m = error.message.toLowerCase();
      if (m.includes("subtarefa") || m.includes("tarefa-pai")) {
        return err(error.message, "validation_parent_task_id");
      }
      return dbErr(error, "applyTaskTemplate.insert");
    }
    if (!row) return err("Falha ao criar tarefa.", "no_data");

    createdTaskIds.push(row.id);
    itemToTask.set(item.id, row.id);

    if (input.default_assignee_person_id) {
      const syncError = await syncAssignees(supabase, row.id, [
        input.default_assignee_person_id,
      ]);
      if (syncError) {
        return err(
          `Tarefa criada, mas responsável recusado: ${syncError.message}`,
          "assignee_rejected",
        );
      }
    }
    return ok({ id: row.id });
  };

  for (const parent of parents) {
    const res = await insertOne(parent, null);
    if (!res.ok) return res;
    const kids = childrenByParent.get(parent.id) ?? [];
    for (const child of kids) {
      const parentTaskId = itemToTask.get(parent.id) ?? null;
      const childRes = await insertOne(child, parentTaskId);
      if (!childRes.ok) return childRes;
    }
  }

  return ok({ createdTaskIds });
}