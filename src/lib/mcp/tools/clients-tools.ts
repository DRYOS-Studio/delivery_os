import { getClientFinancialSummary } from "@/lib/db/queries/client-financial-summary";
import {
  CLIENT_PUBLIC_COLUMNS,
  mergeClientMcpUpdatePatch,
  mergeClientRows,
  splitClientFormPayload,
} from "@/lib/db/client-payload";
import type { Database } from "@/lib/db/types";
import { clientSchema, clientUpdateMcpSchema } from "@/lib/validators/client";
import { isClientJourneyStatus } from "@/lib/utils/client-journey-status";
import {
  clampLimit,
  clampOffset,
  mcpCallerIsAdmin,
  mcpRequireAdmin,
  type McpHandlerContext,
  type McpToolResult,
} from "@/lib/mcp/tools/shared";
import { loadMcpClientCustomFields } from "@/lib/mcp/tools/client-custom-fields-tools";
import { z } from "zod";

const CLIENT_PUBLIC_SELECT = CLIENT_PUBLIC_COLUMNS;

async function attachSensitiveIfAdmin(
  ctx: McpHandlerContext,
  rows: Database["public"]["Tables"]["clients"]["Row"][],
): Promise<unknown[]> {
  const isAdmin = await mcpCallerIsAdmin(ctx.supabase, ctx.callerUserId);
  if (!isAdmin) {
    return rows.map((r) =>
      mergeClientRows(r, null),
    );
  }
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const { data: sens, error } = await ctx.supabase
    .from("client_sensitive_contacts")
    .select("*")
    .in("client_id", ids);
  if (error) throw new Error(error.message);
  const byId = new Map((sens ?? []).map((s) => [s.client_id, s]));
  return rows.map((r) => mergeClientRows(r, byId.get(r.id) ?? null));
}

export async function mcpListClients(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ clients: unknown[] }>> {
  const includeArchived = args.include_archived === true;
  const limit = clampLimit(args.limit);
  const offset = clampOffset(args.offset);
  const journeyFilter =
    typeof args.journey_status === "string" ? args.journey_status.trim() : "";
  let q = ctx.supabase
    .from("clients")
    .select(CLIENT_PUBLIC_SELECT)
    .order("name", { ascending: true })
    .range(offset, offset + limit - 1);
  if (!includeArchived) q = q.is("archived_at", null);
  if (journeyFilter) {
    if (!isClientJourneyStatus(journeyFilter)) {
      return { ok: false, message: "journey_status inválido." };
    }
    q = q.eq("journey_status", journeyFilter);
  }
  const { data, error } = await q;
  if (error) return { ok: false, message: error.message };
  const merged = await attachSensitiveIfAdmin(ctx, data ?? []);
  const withCustom = await Promise.all(
    merged.map(async (client) => {
      const row = client as Record<string, unknown>;
      const id = typeof row.id === "string" ? row.id : "";
      const custom_fields = id
        ? await loadMcpClientCustomFields(ctx.supabase, id)
        : {};
      return { ...row, custom_fields };
    }),
  );
  return { ok: true, data: { clients: withCustom } };
}

export async function mcpGetClientFinancialSummary(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<Record<string, unknown>>> {
  const id = typeof args.client_id === "string" ? args.client_id.trim() : "";
  if (!id) return { ok: false, message: "client_id obrigatório." };
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  try {
    const s = await getClientFinancialSummary(
      id,
      { includeCac: true },
      ctx.supabase,
    );
    return {
      ok: true,
      data: {
        client_id: s.clientId,
        active_operations_count: s.activeOperationsCount,
        mrr_total: s.mrrTotal,
        monthly_cost_total: s.monthlyCostTotal,
        margin: {
          value: s.margin.value,
          pct: s.margin.pct,
          level: s.margin.level,
        },
        cac_total: s.cacTotal,
        tenure_start_date: s.tenureStartDate,
        contract_monthly_total: s.contractMonthlyTotal,
        contract_mrr_mismatch: s.contractMrrMismatch,
        contract_mrr_delta: s.contractMrrDelta,
        ltv_received: s.ltvReceived,
        receivable_pending: s.receivablePending,
        ltv_cac_ratio: s.ltvCacRatio,
      },
    };
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "Falha ao calcular resumo financeiro.";
    return { ok: false, message };
  }
}

export async function mcpGetClient(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ client: unknown }>> {
  const id = typeof args.client_id === "string" ? args.client_id.trim() : "";
  if (!id) return { ok: false, message: "client_id obrigatório." };
  const { data, error } = await ctx.supabase
    .from("clients")
    .select(CLIENT_PUBLIC_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) return { ok: false, message: error.message };
  if (!data) return { ok: false, message: "Cliente não encontrado.", notFound: true };
  const [client] = await attachSensitiveIfAdmin(ctx, [data]);
  const custom_fields = await loadMcpClientCustomFields(ctx.supabase, id);
  const row = client as Record<string, unknown>;
  return {
    ok: true,
    data: { client: { ...row, custom_fields } },
  };
}

const createClientArgs = clientSchema;

export async function mcpCreateClient(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string; slug: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = createClientArgs.safeParse(args);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const { public: publicRow, sensitive } = splitClientFormPayload(parsed.data);
  const { data, error } = await ctx.supabase
    .from("clients")
    .insert(publicRow)
    .select("id, slug")
    .single();
  if (error) {
    if (error.code === "23505") return { ok: false, message: "Slug já em uso." };
    return { ok: false, message: error.message };
  }
  if (!data) return { ok: false, message: "Falha ao criar." };
  const { error: sensErr } = await ctx.supabase
    .from("client_sensitive_contacts")
    .upsert({ client_id: data.id, ...sensitive }, { onConflict: "client_id" });
  if (sensErr) {
    await ctx.supabase.from("clients").delete().eq("id", data.id);
    return { ok: false, message: sensErr.message };
  }
  return { ok: true, data };
}

export async function mcpUpdateClient(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const id = typeof args.client_id === "string" ? args.client_id.trim() : "";
  if (!id) return { ok: false, message: "client_id obrigatório." };
  const { client_id: _cid, idempotency_key: _ik, ...rest } = args;
  void _cid;
  void _ik;
  const parsed = clientUpdateMcpSchema.safeParse(rest);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const { data: currentPub, error: loadErr } = await ctx.supabase
    .from("clients")
    .select(CLIENT_PUBLIC_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (loadErr) return { ok: false, message: loadErr.message };
  if (!currentPub) {
    return { ok: false, message: "Cliente não encontrado.", notFound: true };
  }
  const { data: currentSens, error: sensLoadErr } = await ctx.supabase
    .from("client_sensitive_contacts")
    .select("*")
    .eq("client_id", id)
    .maybeSingle();
  if (sensLoadErr) return { ok: false, message: sensLoadErr.message };
  const current = mergeClientRows(currentPub, currentSens ?? null);
  const merged = mergeClientMcpUpdatePatch(current, parsed.data);
  const { public: publicRow, sensitive } = splitClientFormPayload(merged);
  const { error } = await ctx.supabase.from("clients").update(publicRow).eq("id", id);
  if (error) {
    if (error.code === "23505") return { ok: false, message: "Slug já em uso." };
    return { ok: false, message: error.message };
  }
  const sensBase = currentSens
    ? (({ client_id: _c, created_at: _a, updated_at: _u, ...r }) => r)(
        currentSens,
      )
    : null;
  const { error: sensErr } = await ctx.supabase
    .from("client_sensitive_contacts")
    .upsert(
      { client_id: id, ...(sensBase ?? {}), ...sensitive },
      { onConflict: "client_id" },
    );
  if (sensErr) return { ok: false, message: sensErr.message };
  return { ok: true, data: { id } };
}

export async function mcpArchiveClient(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const id = typeof args.client_id === "string" ? args.client_id.trim() : "";
  if (!id) return { ok: false, message: "client_id obrigatório." };
  if (args.confirm !== true) {
    return {
      ok: false,
      message: "Arquivar cliente exige confirm: true (cascata via archive_client_cascade).",
    };
  }
  const { error } = await ctx.supabase.rpc("archive_client_cascade", {
    p_client_id: id,
  });
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { id } };
}

export async function mcpRestoreClient(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const id = typeof args.client_id === "string" ? args.client_id.trim() : "";
  if (!id) return { ok: false, message: "client_id obrigatório." };
  const { error } = await ctx.supabase
    .from("clients")
    .update({ archived_at: null })
    .eq("id", id);
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { id } };
}

const updateJourneyArgs = z.object({
  client_id: z.string().uuid(),
  journey_status: z.enum([
    "em_cadastro",
    "onboarding_pendente",
    "onboarding_agendado",
    "em_implantacao",
    "ativo",
    "pausado",
    "encerrado",
  ]),
  idempotency_key: z.string().min(8).max(200).optional(),
});

export async function mcpUpdateClientJourneyStatus(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string; journey_status: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const { idempotency_key: _ik, ...rest } = args;
  void _ik;
  const parsed = updateJourneyArgs.safeParse(rest);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }
  const { error } = await ctx.supabase
    .from("clients")
    .update({ journey_status: parsed.data.journey_status })
    .eq("id", parsed.data.client_id)
    .is("archived_at", null);
  if (error) return { ok: false, message: error.message };
  return {
    ok: true,
    data: { id: parsed.data.client_id, journey_status: parsed.data.journey_status },
  };
}