import { cache } from "react";
import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
import {
  type TaskStatusCatalogEntry,
  type TaskStatusSemantic,
} from "@/lib/tasks/task-status-catalog";
import type { PillVariant } from "@/components/ui/Pill";

type Row = Pick<
  Database["public"]["Tables"]["task_status_catalog"]["Row"],
  | "key"
  | "label"
  | "pill_variant"
  | "sort_order"
  | "semantic_category"
  | "is_system"
  | "is_active"
  | "archived_at"
>;

function mapRow(row: Row): TaskStatusCatalogEntry {
  return {
    key: row.key,
    label: row.label,
    pillVariant: row.pill_variant as PillVariant,
    sortOrder: row.sort_order,
    semanticCategory: row.semantic_category as TaskStatusSemantic,
    isSystem: row.is_system,
    isActive: row.is_active,
    archivedAt: row.archived_at,
  };
}

export const getTaskStatusCatalog = cache(async (): Promise<TaskStatusCatalogEntry[]> => {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("task_status_catalog")
    .select(
      "key, label, pill_variant, sort_order, semantic_category, is_system, is_active, archived_at",
    )
    .order("sort_order", { ascending: true });
  if (error) throw new Error(`getTaskStatusCatalog: ${error.message}`);
  return (data ?? []).map(mapRow);
});

export async function listTaskStatusCatalogForAdmin(): Promise<TaskStatusCatalogEntry[]> {
  return getTaskStatusCatalog();
}