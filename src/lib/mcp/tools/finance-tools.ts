import { listAdminPayables } from "@/lib/db/queries/admin-finance-payables";
import { listAdminReceivables } from "@/lib/db/queries/admin-finance-receivables";
import {
  getFinancialSettings,
  upsertFinancialSettings,
} from "@/lib/db/queries/financial-settings";
import { financialSettingsSchema } from "@/lib/validators/financial-settings";
import { assertCompanyPayableScope } from "@/lib/db/company-payable-scope";
import {
  CompanyPayableDeleteError,
  type CompanyPayableRow,
  deleteCompanyPayable,
  getCompanyPayable,
  listCompanyPayables,
} from "@/lib/db/queries/company-payables";
import { createServer } from "@/lib/db/client";
import {
  createCompanyPayableSchema,
  markCompanyPayablePaidSchema,
  mcpDeleteCompanyPayableSchema,
  patchCompanyPayableMcpSchema,
} from "@/lib/validators/company-payable";
import {
  mcpRequireAdmin,
  type McpHandlerContext,
  type McpToolResult,
} from "@/lib/mcp/tools/shared";
import { z } from "zod";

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

function serializeCompanyPayable(r: CompanyPayableRow) {
  return {
    id: r.id,
    description: r.description,
    category: r.category,
    amount: r.amount,
    due_date: r.dueDate,
    paid_at: r.paidAt,
    paid_amount: r.paidAmount,
    payment_method: r.paymentMethod,
    client_id: r.clientId,
    operation_id: r.operationId,
    recurrence_monthly: r.recurrenceMonthly,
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
    const row = await getFinancialSettings(supabase);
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

const createCompanyArgs = createCompanyPayableSchema;

export async function mcpCreateCompanyPayable(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ payable: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = createCompanyArgs.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  const supabase = ctx.supabase ?? (await createServer());
  const { data, error } = await supabase
    .from("company_payables")
    .insert({
      description: parsed.data.description,
      category: parsed.data.category,
      amount: parsed.data.amount,
      due_date: parsed.data.due_date,
      notes: parsed.data.notes,
      client_id: parsed.data.client_id,
      operation_id: parsed.data.operation_id,
      recurrence_monthly: parsed.data.recurrence_monthly,
    })
    .select(
      "id, description, category, amount, due_date, paid_at, paid_amount, payment_method, notes, client_id, operation_id, recurrence_monthly, voided_at, created_at, updated_at",
    )
    .single();
  if (error) return { ok: false, message: error.message };
  const list = await listCompanyPayables(supabase);
  const row = list.find((p) => p.id === data.id);
  return {
    ok: true,
    data: {
      payable: row ? serializeCompanyPayable(row) : { id: data.id },
    },
  };
}

const markPaidArgs = markCompanyPayablePaidSchema.extend({
  payable_id: z.string().uuid(),
});

export async function mcpUpdateCompanyPayable(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ payable: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = patchCompanyPayableMcpSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  const supabase = ctx.supabase ?? (await createServer());
  const { payable_id, ...fields } = parsed.data;

  const existing = await getCompanyPayable(payable_id, supabase);
  if (!existing) {
    return { ok: false, message: "Conta não encontrada.", notFound: true };
  }
  if (existing.voidedAt) {
    return { ok: false, message: "Conta anulada não pode ser editada." };
  }
  if (existing.paidAt) {
    return { ok: false, message: "Conta paga não pode ser editada." };
  }

  const nextClientId =
    fields.client_id !== undefined ? fields.client_id : existing.clientId;
  const nextOperationId =
    fields.operation_id !== undefined
      ? fields.operation_id
      : existing.operationId;

  try {
    await assertCompanyPayableScope(supabase, nextClientId, nextOperationId);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Escopo inválido.";
    return { ok: false, message };
  }

  const { error } = await supabase
    .from("company_payables")
    .update({
      ...(fields.description !== undefined ? { description: fields.description } : {}),
      ...(fields.category !== undefined ? { category: fields.category } : {}),
      ...(fields.amount !== undefined ? { amount: fields.amount } : {}),
      ...(fields.due_date !== undefined ? { due_date: fields.due_date } : {}),
      ...(fields.notes !== undefined ? { notes: fields.notes } : {}),
      ...(fields.client_id !== undefined ? { client_id: fields.client_id } : {}),
      ...(fields.operation_id !== undefined
        ? { operation_id: fields.operation_id }
        : {}),
      ...(fields.recurrence_monthly !== undefined
        ? { recurrence_monthly: fields.recurrence_monthly }
        : {}),
    })
    .eq("id", payable_id);
  if (error) return { ok: false, message: error.message };

  const row = await getCompanyPayable(payable_id, supabase);
  return {
    ok: true,
    data: { payable: row ? serializeCompanyPayable(row) : { id: payable_id } },
  };
}

export async function mcpDeleteCompanyPayable(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = mcpDeleteCompanyPayableSchema.safeParse(args);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const message =
      issue?.code === "unrecognized_keys"
        ? `Campo desconhecido: ${issue.keys.join(", ")}.`
        : (issue?.message ?? "Parâmetros inválidos.");
    return { ok: false, message };
  }
  void parsed.data.idempotency_key;
  const supabase = ctx.supabase ?? (await createServer());
  try {
    await deleteCompanyPayable(parsed.data.payable_id, supabase);
    return { ok: true, data: { id: parsed.data.payable_id } };
  } catch (e) {
    if (e instanceof CompanyPayableDeleteError) {
      return {
        ok: false,
        message: e.message,
        ...(e.code === "not_found" ? { notFound: true as const } : {}),
      };
    }
    const message = e instanceof Error ? e.message : "Falha ao excluir conta.";
    return { ok: false, message };
  }
}

export async function mcpMarkCompanyPayablePaid(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = markPaidArgs.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  const supabase = ctx.supabase ?? (await createServer());
  const { error } = await supabase
    .from("company_payables")
    .update({
      paid_at: parsed.data.paid_at,
      paid_amount: parsed.data.paid_amount,
      payment_method: parsed.data.payment_method,
    })
    .eq("id", parsed.data.payable_id);
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { id: parsed.data.payable_id } };
}