import { listAdminPayables } from "@/lib/db/queries/admin-finance-payables";
import { listAdminReceivables } from "@/lib/db/queries/admin-finance-receivables";
import {
  type CompanyPayableRow,
  listCompanyPayables,
} from "@/lib/db/queries/company-payables";
import { createServer } from "@/lib/db/client";
import {
  createCompanyPayableSchema,
  markCompanyPayablePaidSchema,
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