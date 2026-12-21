import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { applyTaskTemplateToFrente } from "@/lib/task-templates/apply-template";
import { assertActiveTaskStatusKey } from "@/lib/tasks/assert-active-task-status";
import {
  applyTaskTemplateSchema,
  taskTemplateSchema,
} from "@/lib/validators/task-template";
import {
  type McpHandlerContext,
  type McpToolResult,
} from "@/lib/mcp/tools/shared";
import { z } from "zod";

const listArgs = z.object({
  include_archived: z.boolean().optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

export async function mcpListTaskTemplates(
  supabase: SupabaseClient<Database>,
  rawArgs: Record<string, unknown>,
): Promise<McpToolResult<{ templates: unknown[] }>> {
  const parsed = listArgs.safeParse(rawArgs);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Args inválidos." };
  }
  let q = supabase
    .from("task_templates")
    .select("id, name, description, category, tags, archived_at, created_at, updated_at")
    .order("name", { ascending: true })
    .limit(parsed.data.limit ?? 50);
  if (!parsed.data.include_archived) {
    q = q.is("archived_at", null);
  }
  const { data, error } = await q;
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { templates: data ?? [] } };
}

const getArgs = z.object({ template_id: z.string().uuid() });

export async function mcpGetTaskTemplate(
  supabase: SupabaseClient<Database>,
  rawArgs: Record<string, unknown>,
): Promise<McpToolResult<{ template: unknown; items: unknown[] }>> {
  const parsed = getArgs.safeParse(rawArgs);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "template_id obrigatório." };
  }
  const { data: template, error: tErr } = await supabase
    .from("task_templates")
    .select("id, name, description, category, tags, archived_at, created_at, updated_at")
    .eq("id", parsed.data.template_id)
    .maybeSingle();
  if (tErr) return { ok: false, message: tErr.message };
  if (!template) return { ok: false, message: "Modelo não encontrado." };

  const { data: items, error: iErr } = await supabase
    .from("task_template_items")
    .select(
      "id, template_id, parent_item_id, title, description, task_kind, due_offset_days, sort_order, default_status",
    )
    .eq("template_id", parsed.data.template_id)
    .order("sort_order", { ascending: true });
  if (iErr) return { ok: false, message: iErr.message };

  return { ok: true, data: { template, items: items ?? [] } };
}

export async function mcpCreateTaskTemplate(
  ctx: McpHandlerContext,
  rawArgs: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const parsed = taskTemplateSchema.safeParse(rawArgs);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const { data, error } = await ctx.supabase
    .from("task_templates")
    .insert({
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      category: parsed.data.category ?? null,
      tags: parsed.data.tags ?? null,
      created_by: ctx.callerUserId,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { ok: false, message: "Nome de modelo já existe." };
    return { ok: false, message: error.message };
  }
  if (!data) return { ok: false, message: "Falha ao criar." };
  return { ok: true, data: { id: data.id } };
}

export async function mcpApplyTaskTemplate(
  ctx: McpHandlerContext,
  rawArgs: Record<string, unknown>,
): Promise<McpToolResult<{ created_task_ids: string[] }>> {
  const parsed = applyTaskTemplateSchema.safeParse(rawArgs);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos." };
  }

  const { data: items, error } = await ctx.supabase
    .from("task_template_items")
    .select(
      "id, parent_item_id, title, description, task_kind, due_offset_days, default_status, sort_order",
    )
    .eq("template_id", parsed.data.template_id);
  if (error) return { ok: false, message: error.message };

  for (const row of parsed.data.items) {
    const statusErr = await assertActiveTaskStatusKey(ctx.supabase, row.status);
    if (statusErr) return { ok: false, message: statusErr };
  }

  const result = await applyTaskTemplateToFrente(ctx.supabase, parsed.data, items ?? []);
  if (!result.ok) return { ok: false, message: result.error };
  return { ok: true, data: { created_task_ids: result.data.createdTaskIds } };
}
