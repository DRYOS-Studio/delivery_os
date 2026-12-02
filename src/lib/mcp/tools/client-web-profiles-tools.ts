import {
  clientWebProfileCreateSchema,
  clientWebProfileUpdateSchema,
} from "@/lib/validators/client-web-profile";
import {
  clampLimit,
  mcpRequireAdmin,
  type McpHandlerContext,
  type McpToolResult,
} from "@/lib/mcp/tools/shared";

const SELECT =
  "id, client_id, kind, url, label, sort_order, archived_at, created_at, updated_at";

export async function mcpListClientWebProfiles(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ profiles: unknown[] }>> {
  const clientId =
    typeof args.client_id === "string" ? args.client_id.trim() : "";
  if (!clientId) return { ok: false, message: "client_id obrigatório." };
  const limit = clampLimit(args.limit);
  const includeArchived = args.include_archived === true;
  let q = ctx.supabase
    .from("client_web_profiles")
    .select(SELECT)
    .eq("client_id", clientId)
    .order("kind", { ascending: true })
    .order("sort_order", { ascending: true })
    .limit(limit);
  if (!includeArchived) q = q.is("archived_at", null);
  const { data, error } = await q;
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { profiles: data ?? [] } };
}

export async function mcpCreateClientWebProfile(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = clientWebProfileCreateSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }
  const { data, error } = await ctx.supabase
    .from("client_web_profiles")
    .insert({
      client_id: parsed.data.client_id,
      kind: parsed.data.kind,
      url: parsed.data.url,
      label: parsed.data.label ?? null,
    })
    .select("id")
    .single();
  if (error) return { ok: false, message: error.message };
  if (!data) return { ok: false, message: "Falha ao criar." };
  return { ok: true, data: { id: data.id } };
}

export async function mcpUpdateClientWebProfile(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = clientWebProfileUpdateSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }
  const { profile_id, ...body } = parsed.data;
  const { error } = await ctx.supabase
    .from("client_web_profiles")
    .update({
      kind: body.kind,
      url: body.url,
      label: body.label ?? null,
    })
    .eq("id", profile_id);
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { id: profile_id } };
}

export async function mcpArchiveClientWebProfile(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const id =
    typeof args.profile_id === "string" ? args.profile_id.trim() : "";
  if (!id) return { ok: false, message: "profile_id obrigatório." };
  const { error } = await ctx.supabase
    .from("client_web_profiles")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .is("archived_at", null);
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { id } };
}