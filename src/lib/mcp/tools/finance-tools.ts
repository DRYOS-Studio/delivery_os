import { listAdminPayables } from "@/lib/db/queries/admin-finance-payables";
import { listAdminReceivables } from "@/lib/db/queries/admin-finance-receivables";
import {
  getFinancialSettingsWithClient,
  upsertFinancialSettings,
} from "@/lib/db/queries/financial-settings";
import { financialSettingsSchema } from "@/lib/validators/financial-settings";
import { createServer } from "@/lib/db/client";
import {
  mcpRequireAdmin,
  type McpHandlerContext,
  type McpToolResult,
} from "@/lib/mcp/tools/shared";

function serializeReceivable(r: Awaited<
  ReturnType<typeof listAdminReceivables>
>["rows"][number]) {
  return {
    id: r.id,
    client_id: r.clientId,
    client_name: r.clientName,
    operation_id: r.operationId,
    operation_name: r.operationName,
    charge_type: r.chargeType,
    competence: r.competence,
    due_date: r.dueDate,
    net_due: r.netDue,
    paid_amount: r.paidAmount,
    open_amount: r.openAmount,
    effective_status: r.effectiveStatus,
    payment_method: r.paymentMethod,
    gateway_fee: r.gatewayFee,
    net_received: r.netReceived,
    settled_at: r.settledAt,
  };
}

function serializePayable(
  r: Awaited<ReturnType<typeof listAdminPayables>>["rows"][number],
) {
  return {
    id: r.sourceId,
    origin: r.origin,
    payee: r.payee,
    category: r.category,
    client_id: r.clientId,
    operation_id: r.operationId,
    due_date: r.dueDate,
    amount: r.amount,
    status: r.uiStatus,
    paid_at: r.paidAt,
    payment_method: r.paymentMethod,
  };
}

export async function mcpGetFinancialSettings(
  ctx: McpHandlerContext,
  _args: Record<string, unknown>,
): Promise<McpToolResult<{ settings: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  try {
    const supabase = ctx.supabase ?? (await createServer());
    const row = await getFinancialSettingsWithClient(supabase);
    return {
      ok: true,
      data: {
        settings: {
          initial_cash_balance: row.initialCashBalance,
          initial_cash_date: row.initialCashDate,
          monthly_profit_goal: row.monthlyProfitGoal,
          notes: row.notes,
          updated_at: row.updatedAt,
        },
      },
    };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao ler configurações.",
    };
  }
}

export async function mcpUpdateFinancialSettings(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ settings: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = financialSettingsSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  try {
    const supabase = ctx.supabase ?? (await createServer());
    const row = await upsertFinancialSettings(
      {
        initialCashBalance: parsed.data.initial_cash_balance,
        initialCashDate: parsed.data.initial_cash_date,
        monthlyProfitGoal: parsed.data.monthly_profit_goal,
        notes: parsed.data.notes,
      },
      supabase,
    );
    return {
      ok: true,
      data: {
        settings: {
          initial_cash_balance: row.initialCashBalance,
          initial_cash_date: row.initialCashDate,
          monthly_profit_goal: row.monthlyProfitGoal,
          notes: row.notes,
          updated_at: row.updatedAt,
        },
      },
    };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao salvar configurações.",
    };
  }
}

export async function mcpListReceivables(
  ctx: McpHandlerContext,
  _args: Record<string, unknown>,
): Promise<McpToolResult<{ receivables: unknown[]; summary: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  try {
    const supabase = ctx.supabase ?? (await createServer());
    const { rows, summary } = await listAdminReceivables(supabase);
    return {
      ok: true,
      data: {
        receivables: rows.map(serializeReceivable),
        summary,
      },
    };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao listar a receber.",
    };
  }
}

export async function mcpListPayables(
  ctx: McpHandlerContext,
  _args: Record<string, unknown>,
): Promise<McpToolResult<{ payables: unknown[]; summary: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  try {
    const supabase = ctx.supabase ?? (await createServer());
    const { rows, summary } = await listAdminPayables(supabase);
    return {
      ok: true,
      data: {
        payables: rows.map(serializePayable),
        summary,
      },
    };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao listar a pagar.",
    };
  }
}

const MCP_LEGACY_CREATE_COMPANY_PAYABLE =
  "company_payables e legado e nao aceita novos lancamentos. Use create_account_payable.";

const MCP_LEGACY_UPDATE_COMPANY_PAYABLE =
  "company_payables e legado e nao aceita edicao. Localize a copia em accounts_payable com list_accounts_payable e use update_account_payable.";

const MCP_LEGACY_MARK_COMPANY_PAYABLE_PAID =
  "company_payables e legado. De baixa na copia em accounts_payable com mark_account_payable_paid.";

const MCP_LEGACY_DELETE_COMPANY_PAYABLE =
  "company_payables e legado e nao aceita exclusao. Use delete_account_payable na copia em accounts_payable.";

export async function mcpCreateCompanyPayable(
  ctx: McpHandlerContext,
  _args: Record<string, unknown>,
): Promise<McpToolResult<{ payable: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  return { ok: false, message: MCP_LEGACY_CREATE_COMPANY_PAYABLE };
}

export async function mcpUpdateCompanyPayable(
  ctx: McpHandlerContext,
  _args: Record<string, unknown>,
): Promise<McpToolResult<{ payable: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  return { ok: false, message: MCP_LEGACY_UPDATE_COMPANY_PAYABLE };
}

export async function mcpDeleteCompanyPayable(
  ctx: McpHandlerContext,
  _args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  return { ok: false, message: MCP_LEGACY_DELETE_COMPANY_PAYABLE };
}

export async function mcpMarkCompanyPayablePaid(
  ctx: McpHandlerContext,
  _args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  return { ok: false, message: MCP_LEGACY_MARK_COMPANY_PAYABLE_PAID };
}