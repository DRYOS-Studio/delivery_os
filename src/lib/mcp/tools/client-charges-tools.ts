import {
  cancelClientCharge,
  createClientCharge,
  deleteClientCharge,
  generateClientChargesFromContract,
  listClientCharges,
  markClientChargePaid,
  undoClientChargePayment,
  updateClientCharge,
  type ClientChargeRow,
} from "@/lib/db/queries/client-charges";
import type { ClientChargeDiscountKind } from "@/lib/utils/client-charge-amount";
import {
  createClientChargeSchema,
  generateClientChargesSchema,
  markClientChargePaidSchema,
  undoClientChargePaymentSchema,
  updateClientChargePatchSchema,
} from "@/lib/validators/client-charge";
import {
  mcpRequireAdmin,
  type McpHandlerContext,
  type McpToolResult,
} from "@/lib/mcp/tools/shared";
import { z } from "zod";

function serializeCharge(c: ClientChargeRow) {
  return {
    id: c.id,
    client_id: c.clientId,
    client_contract_id: c.clientContractId,
    operation_id: c.operationId,
    charge_type: c.chargeType,
    competence: c.competence,
    due_date: c.dueDate,
    amount: c.amount,
    discount_kind: c.discountKind,
    discount_input: c.discountInput,
    discount_amount: c.discountAmount,
    net_due: c.netDue,
    status: c.status,
    effective_status: c.effectiveStatus,
    open_amount: c.openAmount,
    paid_at: c.paidAt,
    paid_amount: c.paidAmount,
    payment_method: c.paymentMethod,
    gateway_fee: c.gatewayFee,
    net_received: c.netReceived,
    settled_at: c.settledAt,
    notes: c.notes,
    external_provider: c.externalProvider,
    external_id: c.externalId,
  };
}

const listArgs = z.object({
  client_id: z.string().uuid(),
  contract_id: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(200).optional(),
});

export async function mcpListClientCharges(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ charges: unknown[] }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = listArgs.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  try {
    const listOpts: { contractId?: string; limit?: number } = {
      limit: parsed.data.limit ?? 100,
    };
    if (parsed.data.contract_id !== undefined) {
      listOpts.contractId = parsed.data.contract_id;
    }
    const charges = await listClientCharges(
      parsed.data.client_id,
      listOpts,
      ctx.supabase,
    );
    return { ok: true, data: { charges: charges.map(serializeCharge) } };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Falha ao listar cobranças.";
    return { ok: false, message };
  }
}

export async function mcpGenerateClientCharges(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<
  McpToolResult<{ inserted: number; skipped: number; charge_ids: string[] }>
> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = generateClientChargesSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  try {
    const result = await generateClientChargesFromContract(
      parsed.data.contract_id,
      parsed.data.months_ahead,
      ctx.supabase,
    );
    return {
      ok: true,
      data: {
        inserted: result.inserted,
        skipped: result.skipped,
        charge_ids: result.chargeIds,
      },
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Falha ao gerar cobranças.";
    return { ok: false, message };
  }
}

const markPaidArgs = markClientChargePaidSchema.extend({
  charge_id: z.string().uuid(),
});

export async function mcpMarkClientChargePaid(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ charge: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = markPaidArgs.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  try {
    const payInput: Parameters<typeof markClientChargePaid>[1] = {
      paidAt: parsed.data.paid_at,
      paidAmount: parsed.data.paid_amount,
      paymentMethod: parsed.data.payment_method,
      gatewayFee: parsed.data.gateway_fee,
      settledAt: parsed.data.settled_at,
    };
    if (parsed.data.net_received !== undefined) {
      payInput.netReceived = parsed.data.net_received;
    }
    const row = await markClientChargePaid(
      parsed.data.charge_id,
      payInput,
      ctx.supabase,
    );
    return { ok: true, data: { charge: serializeCharge(row) } };
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "Falha ao marcar cobrança como paga.";
    return { ok: false, message };
  }
}

const updateArgs = updateClientChargePatchSchema.extend({
  charge_id: z.string().uuid(),
});

export async function mcpUpdateClientCharge(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ charge: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = updateArgs.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  try {
    const updateInput: Parameters<typeof updateClientCharge>[1] = {};
    if (parsed.data.amount !== undefined) updateInput.amount = parsed.data.amount;
    if (parsed.data.due_date !== undefined) updateInput.dueDate = parsed.data.due_date;
    if (parsed.data.competence !== undefined) {
      updateInput.competence = parsed.data.competence;
    }
    if (parsed.data.notes !== undefined) updateInput.notes = parsed.data.notes;
    if (parsed.data.discount_kind !== undefined) {
      updateInput.discountKind = parsed.data.discount_kind as ClientChargeDiscountKind;
      updateInput.discountInput =
        parsed.data.discount_kind === "none" ? null : parsed.data.discount_input ?? null;
    }
    if (parsed.data.gateway_fee !== undefined) {
      updateInput.gatewayFee = parsed.data.gateway_fee;
    }
    if (parsed.data.settled_at !== undefined) {
      updateInput.settledAt = parsed.data.settled_at;
    }
    if (parsed.data.net_received !== undefined) {
      updateInput.netReceived = parsed.data.net_received;
    }
    if (parsed.data.status !== undefined) {
      updateInput.status = parsed.data.status;
    }
    if (parsed.data.operation_id !== undefined) {
      updateInput.operationId = parsed.data.operation_id;
    }
    const row = await updateClientCharge(
      parsed.data.charge_id,
      updateInput,
      ctx.supabase,
    );
    return { ok: true, data: { charge: serializeCharge(row) } };
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "Falha ao atualizar cobrança.";
    return { ok: false, message };
  }
}

const chargeIdOnly = z.object({ charge_id: z.string().uuid() });

export async function mcpCreateClientCharge(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ charge: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = createClientChargeSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  try {
    const row = await createClientCharge(
      {
        clientId: parsed.data.client_id,
        clientContractId: parsed.data.client_contract_id ?? null,
        operationId: parsed.data.operation_id ?? null,
        chargeType: parsed.data.charge_type,
        competence: parsed.data.competence,
        dueDate: parsed.data.due_date,
        amount: parsed.data.amount,
        notes: parsed.data.notes ?? null,
        discountKind: parsed.data.discount_kind,
        discountInput: parsed.data.discount_input ?? null,
        paidAt: parsed.data.paid_at ?? null,
        paidAmount: parsed.data.paid_amount ?? null,
        paymentMethod: parsed.data.payment_method ?? null,
        gatewayFee: parsed.data.gateway_fee ?? null,
        settledAt: parsed.data.settled_at ?? null,
        netReceived: parsed.data.net_received ?? null,
      },
      ctx.supabase,
    );
    return { ok: true, data: { charge: serializeCharge(row) } };
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "Falha ao criar cobrança.";
    return { ok: false, message };
  }
}

export async function mcpDeleteClientCharge(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ charge_id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = chargeIdOnly.safeParse(args);
  if (!parsed.success) {
    return { ok: false, message: "charge_id inválido." };
  }
  try {
    await deleteClientCharge(parsed.data.charge_id, ctx.supabase);
    return { ok: true, data: { charge_id: parsed.data.charge_id } };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Falha ao apagar cobrança.";
    return { ok: false, message };
  }
}

export async function mcpCancelClientCharge(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ charge: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = chargeIdOnly.safeParse(args);
  if (!parsed.success) {
    return { ok: false, message: "charge_id inválido." };
  }
  try {
    const row = await cancelClientCharge(parsed.data.charge_id, ctx.supabase);
    return { ok: true, data: { charge: serializeCharge(row) } };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Falha ao cancelar cobrança.";
    return { ok: false, message };
  }
}

const undoArgs = undoClientChargePaymentSchema.extend({
  charge_id: z.string().uuid(),
});

export async function mcpUndoClientChargePayment(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ charge: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = undoArgs.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  try {
    const input =
      parsed.data.new_paid_amount !== undefined
        ? { newPaidAmount: parsed.data.new_paid_amount }
        : {};
    const row = await undoClientChargePayment(
      parsed.data.charge_id,
      input,
      ctx.supabase,
    );
    return { ok: true, data: { charge: serializeCharge(row) } };
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "Falha ao desfazer recebimento.";
    return { ok: false, message };
  }
}
