"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErr, err, ok } from "@/lib/actions/_types";
import { requireAdminAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
import { TASK_STATUS_SEMANTICS } from "@/lib/tasks/task-status-catalog";

const labelSchema = z
  .string()
  .trim()
  .min(2, "Mínimo 2 caracteres.")
  .max(80, "Máximo 80 caracteres.");

const pillSchema = z.enum(["neutral", "oak", "sage", "ok", "warning", "critical"]);

const semanticSchema = z.enum(TASK_STATUS_SEMANTICS);

function statusKeyFromLabel(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 63);
}

const createSchema = z.object({
  label: labelSchema,
  pillVariant: pillSchema,
  semanticCategory: semanticSchema,
  sortOrder: z.number().int().min(0).max(9999),
});

export async function createTaskStatusAction(
  input: z.infer<typeof createSchema>,
): Promise<ActionResult<{ key: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.", "validation_failed");
  }

  let key = statusKeyFromLabel(parsed.data.label);
  if (!key) return err("Nome inválido (vazio após normalizar).", "validation_failed");

  const supabase = await createServer();
  const { data: existing } = await supabase
    .from("task_status_catalog")
    .select("key")
    .eq("key", key)
    .maybeSingle();
  if (existing) {
    key = `${key}_${Date.now().toString(36).slice(-4)}`;
  }

  const { error } = await supabase.from("task_status_catalog").insert({
    key,
    label: parsed.data.label,
    pill_variant: parsed.data.pillVariant,
    semantic_category: parsed.data.semanticCategory,
    sort_order: parsed.data.sortOrder,
    is_system: false,
    is_active: true,
  });
  if (error) return dbErr(error, "createTaskStatusAction");

  revalidateTaskStatusPaths();
  return ok({ key });
}

const updateSchema = z.object({
  key: z.string().min(1),
  label: labelSchema.optional(),
  pillVariant: pillSchema.optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  semanticCategory: semanticSchema.optional(),
});

export async function updateTaskStatusAction(
  input: z.infer<typeof updateSchema>,
): Promise<ActionResult<{ key: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.", "validation_failed");
  }

  type CatalogUpdate = Database["public"]["Tables"]["task_status_catalog"]["Update"];
  const patch: CatalogUpdate = {};
  if (parsed.data.label !== undefined) patch.label = parsed.data.label;
  if (parsed.data.pillVariant !== undefined) patch.pill_variant = parsed.data.pillVariant;
  if (parsed.data.sortOrder !== undefined) patch.sort_order = parsed.data.sortOrder;
  if (parsed.data.semanticCategory !== undefined) {
    patch.semantic_category = parsed.data.semanticCategory;
  }

  if (Object.keys(patch).length === 0) {
    return err("Nada para atualizar.", "validation_failed");
  }

  const supabase = await createServer();
  const { data: row, error: loadErr } = await supabase
    .from("task_status_catalog")
    .select("is_system")
    .eq("key", parsed.data.key)
    .maybeSingle();
  if (loadErr) return dbErr(loadErr, "updateTaskStatusAction");
  if (!row) return err("Status não encontrado.", "not_found");
  if (row.is_system && parsed.data.semanticCategory !== undefined) {
    return err("A categoria semântica de status do sistema não pode ser alterada.", "forbidden");
  }

  const { error } = await supabase
    .from("task_status_catalog")
    .update(patch)
    .eq("key", parsed.data.key);
  if (error) return dbErr(error, "updateTaskStatusAction");

  revalidateTaskStatusPaths();
  return ok({ key: parsed.data.key });
}

export async function setTaskStatusActiveAction(
  key: string,
  active: boolean,
): Promise<ActionResult<{ key: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = await createServer();
  const { data: row, error: loadErr } = await supabase
    .from("task_status_catalog")
    .select("is_system")
    .eq("key", key)
    .maybeSingle();
  if (loadErr) return dbErr(loadErr, "setTaskStatusActiveAction");
  if (!row) return err("Status não encontrado.", "not_found");
  if (row.is_system && !active) {
    return err("Status do sistema não pode ser desativado.", "forbidden");
  }

  const { error } = await supabase
    .from("task_status_catalog")
    .update({
      is_active: active,
      archived_at: active ? null : new Date().toISOString(),
    })
    .eq("key", key);
  if (error) return dbErr(error, "setTaskStatusActiveAction");

  revalidateTaskStatusPaths();
  return ok({ key });
}

function revalidateTaskStatusPaths(): void {
  revalidatePath("/admin/task-statuses");
  revalidatePath("/tasks");
}