import { z } from "zod";
import {
  clampLimit,
  mcpRequireAdmin,
  type McpHandlerContext,
  type McpToolResult,
} from "@/lib/mcp/tools/shared";
import { createAdmin } from "@/lib/db/client";
import { validateWebhookDestinationUrl } from "@/lib/notifications/webhook-url-dns";
import { dispatchTaskWebhookBatch } from "@/lib/integrations/task-webhooks/dispatch";

const DESTINATION_SELECT =
  "id, name, target_url, enabled, event_task_created, event_task_status_changed, event_task_completed, event_task_comment_added, signing_secret_prefix, created_at, updated_at";

const createArgs = z.object({
  name: z.string().trim().min(2).max(80),
  target_url: z.string().trim().url(),
  signing_secret: z.string().trim().min(16).max(256),
  enabled: z.boolean().optional(),
  event_task_created: z.boolean().optional(),
  event_task_status_changed: z.boolean().optional(),
  event_task_completed: z.boolean().optional(),
  event_task_comment_added: z.boolean().optional(),
});

const updateArgs = createArgs
  .partial()
  .extend({ destination_id: z.string().uuid() });

export async function mcpListTaskWebhookDestinations(
  ctx: McpHandlerContext,
): Promise<McpToolResult<{ destinations: unknown[] }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;

  const { data, error } = await ctx.supabase
    .from("task_webhook_destinations")
    .select(DESTINATION_SELECT)
    .order("created_at", { ascending: false });
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { destinations: data ?? [] } };
}

export async function mcpCreateTaskWebhookDestination(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string; secret_prefix?: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;

  const parsed = createArgs.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }
  const d = parsed.data;
  const urlProblem = await validateWebhookDestinationUrl(d.target_url);
  if (urlProblem) {
    return { ok: false, message: `URL inválida: ${urlProblem}.` };
  }
  const { data, error } = await ctx.supabase.rpc("create_task_webhook_destination", {
    p_name: d.name,
    p_target_url: d.target_url,
    p_signing_secret: d.signing_secret,
    p_enabled: d.enabled ?? true,
    p_event_task_created: d.event_task_created ?? true,
    p_event_task_status_changed: d.event_task_status_changed ?? true,
    p_event_task_completed: d.event_task_completed ?? true,
    p_event_task_comment_added: d.event_task_comment_added ?? false,
  });
  if (error) return { ok: false, message: error.message };
  const row = data as { ok?: boolean; id?: string; secret_prefix?: string; code?: string };
  if (!row?.ok || !row.id) {
    return { ok: false, message: row?.code ?? "Falha ao criar." };
  }
  const created: { id: string; secret_prefix?: string } = { id: row.id };
  if (row.secret_prefix) created.secret_prefix = row.secret_prefix;
  return { ok: true, data: created };
}

export async function mcpUpdateTaskWebhookDestination(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;

  const parsed = updateArgs.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }
  const d = parsed.data;
  if (d.target_url) {
    const urlProblem = await validateWebhookDestinationUrl(d.target_url);
    if (urlProblem) {
      return { ok: false, message: `URL inválida: ${urlProblem}.` };
    }
  }
  const { data, error } = await ctx.supabase.rpc("update_task_webhook_destination", {
    p_id: d.destination_id,
    p_name: d.name ?? null,
    p_target_url: d.target_url ?? null,
    p_enabled: d.enabled ?? null,
    p_event_task_created: d.event_task_created ?? null,
    p_event_task_status_changed: d.event_task_status_changed ?? null,
    p_event_task_completed: d.event_task_completed ?? null,
    p_event_task_comment_added: d.event_task_comment_added ?? null,
    p_signing_secret: d.signing_secret ?? null,
  });
  if (error) return { ok: false, message: error.message };
  const row = data as { ok?: boolean; id?: string; code?: string };
  if (!row?.ok) return { ok: false, message: row?.code ?? "Falha ao atualizar." };
  return { ok: true, data: { id: d.destination_id } };
}

export async function mcpTestTaskWebhookDestination(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ outbox_id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;

  const destinationId =
    typeof args.destination_id === "string" ? args.destination_id.trim() : "";
  if (!destinationId) return { ok: false, message: "destination_id obrigatório." };

  const { data, error } = await ctx.supabase.rpc("enqueue_task_webhook_test", {
    p_destination_id: destinationId,
  });
  if (error) return { ok: false, message: error.message };
  const row = data as { ok?: boolean; outbox_id?: string };
  if (!row?.ok || !row.outbox_id) {
    return { ok: false, message: "Falha ao enfileirar teste." };
  }

  const appBaseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  try {
    await dispatchTaskWebhookBatch(createAdmin(), { appBaseUrl, limit: 5 });
  } catch {
    /* cron retoma */
  }

  return { ok: true, data: { outbox_id: row.outbox_id } };
}

export async function mcpListTaskWebhookDeliveries(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ deliveries: unknown[] }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;

  const limit = clampLimit(args.limit, 20, 100);
  const destinationId =
    typeof args.destination_id === "string" ? args.destination_id.trim() : "";

  let q = ctx.supabase
    .from("task_webhook_outbox")
    .select(
      "id, destination_id, event_type, task_id, status, attempt_count, last_http_status, last_error, created_at, delivered_at",
    )
    .order("created_at", { ascending: false })
    .limit(limit);
  if (destinationId) {
    q = q.eq("destination_id", destinationId);
  }
  const { data, error } = await q;
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { deliveries: data ?? [] } };
}