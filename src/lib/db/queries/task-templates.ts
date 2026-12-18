import { createServer } from "@/lib/db/client";

export type TaskTemplateRow = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  tags: string[] | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TaskTemplateItemRow = {
  id: string;
  templateId: string;
  parentItemId: string | null;
  title: string;
  description: string | null;
  taskKind: "general" | "design";
  dueOffsetDays: number | null;
  sortOrder: number;
  defaultStatus: string | null;
};

function mapTemplate(row: {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  tags: string[] | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}): TaskTemplateRow {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category,
    tags: row.tags,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listTaskTemplates(): Promise<TaskTemplateRow[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("task_templates")
    .select(
      "id, name, description, category, tags, archived_at, created_at, updated_at",
    )
    .order("name", { ascending: true });
  if (error) throw new Error(`listTaskTemplates: ${error.message}`);
  if (!data) return [];
  return data.map((row) => mapTemplate(row as Parameters<typeof mapTemplate>[0]));
}

export async function getTaskTemplate(
  id: string,
): Promise<TaskTemplateRow | null> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("task_templates")
    .select(
      "id, name, description, category, tags, archived_at, created_at, updated_at",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`getTaskTemplate: ${error.message}`);
  if (!data) return null;
  return mapTemplate(data as Parameters<typeof mapTemplate>[0]);
}

export async function listTaskTemplateItems(
  templateId: string,
): Promise<TaskTemplateItemRow[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("task_template_items")
    .select(
      "id, template_id, parent_item_id, title, description, task_kind, due_offset_days, sort_order, default_status",
    )
    .eq("template_id", templateId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(`listTaskTemplateItems: ${error.message}`);
  if (!data) return [];
  return data.map((row) => ({
    id: row.id,
    templateId: row.template_id,
    parentItemId: row.parent_item_id,
    title: row.title,
    description: row.description,
    taskKind: row.task_kind as "general" | "design",
    dueOffsetDays: row.due_offset_days,
    sortOrder: row.sort_order,
    defaultStatus: row.default_status,
  }));
}