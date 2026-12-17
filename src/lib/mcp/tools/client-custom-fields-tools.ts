import {
  jsonbToNativeValue,
  parseOptionsFromDb,
  validateCustomFieldMap,
} from "@/lib/client-custom-fields/value";
import { patchClientCustomFieldValuesAdmin } from "@/lib/db/queries/client-custom-fields";
import type { Database, Json } from "@/lib/db/types";

type DefinitionUpdate =
  Database["public"]["Tables"]["client_custom_field_definitions"]["Update"];
import {
  clientCustomFieldDefinitionCreateSchema,
  clientCustomFieldDefinitionUpdateSchema,
  type ClientCustomFieldNativeValue,
} from "@/lib/validators/client-custom-field";
import {
  mcpRequireAdmin,
  type McpHandlerContext,
  type McpToolResult,
} from "@/lib/mcp/tools/shared";
import { z } from "zod";

export async function mcpListClientCustomFieldDefinitions(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ fields: unknown[] }>> {
  const includeArchived = args.include_archived === true;
  if (includeArchived) {
    const denied = await mcpRequireAdmin(ctx);
    if (denied) return denied;
  }
  const { data, error } = await ctx.supabase
    .from("client_custom_field_definitions")
    .select(
      "id, field_key, label, field_type, options, sort_order, is_required, visible_to_members, show_in_registration, archived_at",
    )
    .order("sort_order", { ascending: true });
  if (error) return { ok: false, message: error.message };
  let rows = data ?? [];
  if (!includeArchived) {
    rows = rows.filter((r) => r.archived_at === null);
  }
  const fields = rows.map((r) => ({
    ...r,
    options: parseOptionsFromDb(r.options),
  }));
  return { ok: true, data: { fields } };
}

export async function mcpCreateClientCustomFieldDefinition(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = clientCustomFieldDefinitionCreateSchema.safeParse(args);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const d = parsed.data;
  const { data, error } = await ctx.supabase
    .from("client_custom_field_definitions")
    .insert({
      field_key: d.field_key,
      label: d.label,
      field_type: d.field_type,
      options: d.options ? (d.options as Json) : null,
      sort_order: d.sort_order ?? 0,
      is_required: d.is_required ?? false,
      visible_to_members: d.visible_to_members ?? false,
      show_in_registration: d.show_in_registration ?? false,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { ok: false, message: "Chave já em uso." };
    return { ok: false, message: error.message };
  }
  if (!data) return { ok: false, message: "Falha ao criar." };
  return { ok: true, data: { id: data.id } };
}

export async function mcpUpdateClientCustomFieldDefinition(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const id =
    typeof args.field_definition_id === "string"
      ? args.field_definition_id.trim()
      : typeof args.id === "string"
        ? args.id.trim()
        : "";
  if (!id) return { ok: false, message: "field_definition_id obrigatório." };

  const { field_definition_id: _a, id: _b, idempotency_key: _ik, ...rest } = args;
  void _a;
  void _b;
  void _ik;
  const parsed = clientCustomFieldDefinitionUpdateSchema.safeParse(rest);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const d = parsed.data;
  const patch: DefinitionUpdate = {};
  if (d.label !== undefined) patch.label = d.label;
  if (d.options !== undefined) patch.options = d.options as Json;
  if (d.sort_order !== undefined) patch.sort_order = d.sort_order;
  if (d.is_required !== undefined) patch.is_required = d.is_required;
  if (d.visible_to_members !== undefined) patch.visible_to_members = d.visible_to_members;
  if (d.show_in_registration !== undefined) {
    patch.show_in_registration = d.show_in_registration;
  }
  if (Object.keys(patch).length === 0) {
    return { ok: false, message: "Nada para atualizar." };
  }
  const { error } = await ctx.supabase
    .from("client_custom_field_definitions")
    .update(patch)
    .eq("id", id);
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { id } };
}

export async function mcpArchiveClientCustomFieldDefinition(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const id =
    typeof args.field_definition_id === "string"
      ? args.field_definition_id.trim()
      : typeof args.id === "string"
        ? args.id.trim()
        : "";
  if (!id) return { ok: false, message: "field_definition_id obrigatório." };
  const archived = args.archived !== false;
  const { error } = await ctx.supabase
    .from("client_custom_field_definitions")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { id } };
}

const valuesPatchSchema = z.object({
  client_id: z.string().uuid(),
  custom_fields: z.record(z.string(), z.unknown()),
});

export async function mcpSetClientCustomFieldValues(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ client_id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const { idempotency_key: _ik, ...rest } = args;
  void _ik;
  const parsed = valuesPatchSchema.safeParse(rest);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const { data: defRows, error: defErr } = await ctx.supabase
    .from("client_custom_field_definitions")
    .select(
      "id, field_key, label, field_type, options, sort_order, is_required, visible_to_members, show_in_registration, archived_at",
    )
    .is("archived_at", null);
  if (defErr) return { ok: false, message: defErr.message };
  const definitions = (defRows ?? []).map((r) => ({
    id: r.id,
    field_key: r.field_key,
    label: r.label,
    field_type: r.field_type,
    options: parseOptionsFromDb(r.options),
    sort_order: r.sort_order,
    is_required: r.is_required,
    visible_to_members: r.visible_to_members,
    show_in_registration: r.show_in_registration,
    archived_at: r.archived_at,
  }));
  const onlyKeys = new Set(Object.keys(parsed.data.custom_fields));
  const validated = validateCustomFieldMap(
    definitions,
    parsed.data.custom_fields,
    { onlyKeys },
  );
  if (!validated.ok) return { ok: false, message: validated.error };

  const patch = new Map<string, ClientCustomFieldNativeValue | null>();
  for (const def of definitions) {
    if (!onlyKeys.has(def.field_key)) continue;
    if (validated.byDefinitionId.has(def.id)) {
      patch.set(def.id, validated.byDefinitionId.get(def.id)!);
    } else {
      patch.set(def.id, null);
    }
  }

  try {
    await patchClientCustomFieldValuesAdmin(parsed.data.client_id, patch);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Falha ao gravar valores.";
    return { ok: false, message };
  }
  return { ok: true, data: { client_id: parsed.data.client_id } };
}

export async function loadMcpClientCustomFields(
  supabase: McpHandlerContext["supabase"],
  clientId: string,
): Promise<Record<string, ClientCustomFieldNativeValue>> {
  const { data: values, error } = await supabase
    .from("client_custom_field_values")
    .select("field_definition_id, value")
    .eq("client_id", clientId);
  if (error || !values?.length) return {};

  const defIds = values.map((v) => v.field_definition_id);
  const { data: defs } = await supabase
    .from("client_custom_field_definitions")
    .select("id, field_key, field_type")
    .in("id", defIds);

  const defById = new Map((defs ?? []).map((d) => [d.id, d]));
  const out: Record<string, ClientCustomFieldNativeValue> = {};
  for (const row of values) {
    const def = defById.get(row.field_definition_id);
    if (!def) continue;
    const native = jsonbToNativeValue(def.field_type, row.value);
    if (native !== null) out[def.field_key] = native;
  }
  return out;
}