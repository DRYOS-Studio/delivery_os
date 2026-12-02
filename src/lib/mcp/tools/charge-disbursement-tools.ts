import { createServer } from "@/lib/db/client";
import {
  listClientChargeDisbursementsForClient,
  type ClientChargeDisbursementRow,
} from "@/lib/db/queries/client-charge-disbursements";
import {
  mcpRequireAdmin,
  type McpHandlerContext,
  type McpToolResult,
} from "@/lib/mcp/tools/shared";
import { disbursementOperationCostLinkError } from "@/lib/db/validate-disbursement-operation-cost";
import {
  markChargeDisbursementPaidSchema,
  updateClientChargeDisbursementSchema,
  upsertClientChargeDisbursementSchema,
} from "@/lib/validators/client-charge-disbursement";
import { z } from "zod";

const listSchema = z
  .object({
    client_id: z.string().uuid().optional(),
    client_charge_id: z.string().uuid().optional(),
  })
  .refine((d) => d.client_id || d.client_charge_id, {
    message: "Informe client_id ou client_charge_id.",
  });

function serializeDisbursement(r: ClientChargeDisbursementRow) {
  return {
    id: r.id,
    client_charge_id: r.clientChargeId,
    client_id: r.clientId,
    category: r.category,
    amount: r.amount,
    description: r.description,
    referral_partner_id: r.referralPartnerId,
    referral_partner_name: r.partnerName,
    paid_at: r.paidAt,
  };
}

export async function mcpListClientChargeDisbursements(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ disbursements: unknown[] }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = listSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  const supabase = ctx.supabase ?? (await createServer());

  if (parsed.data.client_charge_id) {
    const { data, error } = await supabase
      .from("client_charge_disbursements")
      .select(
        "id, client_charge_id, client_id, category, amount, description, referral_partner_id, paid_at, referral_partners(name)",
      )
      .eq("client_charge_id", parsed.data.client_charge_id);
    if (error) return { ok: false, message: error.message };
    type Raw = {
      id: string;
      client_charge_id: string;
      client_id: string;
      category: "comissao" | "outros";
      amount: number;
      description: string | null;
      referral_partner_id: string | null;
      paid_at: string | null;
      referral_partners: { name: string } | { name: string }[] | null;
    };
    return {
      ok: true,
      data: {
        disbursements: ((data ?? []) as Raw[]).map((raw) => {
          const p = raw.referral_partners;
          const partnerName = Array.isArray(p)
            ? (p[0]?.name ?? null)
            : (p?.name ?? null);
          return serializeDisbursement({
            id: raw.id,
            clientChargeId: raw.client_charge_id,
            clientId: raw.client_id,
            category: raw.category,
            amount: Number(raw.amount),
            description: raw.description,
            referralPartnerId: raw.referral_partner_id,
            partnerName,
            paidAt: raw.paid_at,
          });
        }),
      },
    };
  }

  try {
    const list = await listClientChargeDisbursementsForClient(
      parsed.data.client_id!,
      supabase,
    );
    return { ok: true, data: { disbursements: list.map(serializeDisbursement) } };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao listar despesas.",
    };
  }
}

const createSchema = upsertClientChargeDisbursementSchema;

export async function mcpCreateClientChargeDisbursement(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const normalized = {
    ...args,
    amount:
      typeof args.amount === "number"
        ? String(args.amount)
        : args.amount,
  };
  const parsed = createSchema.safeParse(normalized);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  const data = parsed.data;
  if (data.category === "outros" && data.referral_partner_id) {
    return { ok: false, message: "Só comissão aceita referral_partner_id." };
  }
  const supabase = ctx.supabase ?? (await createServer());

  const { data: charge, error: cErr } = await supabase
    .from("client_charges")
    .select("id, client_id, paid_amount, status")
    .eq("id", data.client_charge_id)
    .maybeSingle();
  if (cErr) return { ok: false, message: cErr.message };
  if (!charge || charge.client_id !== data.client_id) {
    return { ok: false, message: "Cobrança não encontrada." };
  }
  if (charge.status === "cancelada") {
    return { ok: false, message: "Cobrança cancelada." };
  }
  if (charge.paid_amount === null || charge.paid_amount <= 0) {
    return { ok: false, message: "Registre o recebimento antes de lançar despesas." };
  }

  const { data: row, error } = await supabase
    .from("client_charge_disbursements")
    .insert({
      client_charge_id: data.client_charge_id,
      client_id: data.client_id,
      category: data.category,
      amount: data.amount,
      description: data.description ?? null,
      referral_partner_id:
        data.category === "comissao" ? data.referral_partner_id ?? null : null,
    })
    .select("id")
    .single();
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { id: row.id } };
}

const markPaidSchema = markChargeDisbursementPaidSchema;

const updateDisbursementSchema = updateClientChargeDisbursementSchema;

export async function mcpUpdateClientChargeDisbursement(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const normalized = {
    ...args,
    amount:
      typeof args.amount === "number" ? String(args.amount) : args.amount,
  };
  const parsed = updateDisbursementSchema.safeParse(normalized);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  const supabase = ctx.supabase ?? (await createServer());
  const { disbursement_id: id, operation_cost_id, due_date, amount } = parsed.data;

  const { data: disb, error: readErr } = await supabase
    .from("client_charge_disbursements")
    .select(
      "id, paid_at, referral_partner_id, client_charges(operation_id)",
    )
    .eq("id", id)
    .maybeSingle();
  if (readErr) return { ok: false, message: readErr.message };
  if (!disb) {
    return { ok: false, message: "Despesa não encontrada.", notFound: true };
  }
  if (disb.paid_at) {
    return { ok: false, message: "Despesa já paga — não pode alterar." };
  }

  const chargeEmbed = disb.client_charges as { operation_id: string | null } | null;
  const chargeOperationId = chargeEmbed?.operation_id ?? null;

  const patch: {
    operation_cost_id?: string | null;
    due_date?: string;
    amount?: number;
  } = {};

  if (operation_cost_id !== undefined) {
    if (operation_cost_id === null) {
      patch.operation_cost_id = null;
    } else {
      const { data: cost, error: costErr } = await supabase
        .from("operation_costs")
        .select("id, operation_id, category, referral_partner_id")
        .eq("id", operation_cost_id)
        .maybeSingle();
      if (costErr) return { ok: false, message: costErr.message };
      if (!cost) return { ok: false, message: "Custo não encontrado." };
      const linkErr = disbursementOperationCostLinkError({
        chargeOperationId,
        disbursementPartnerId: disb.referral_partner_id,
        costOperationId: cost.operation_id,
        costPartnerId: cost.referral_partner_id,
        costCategory: cost.category,
      });
      if (linkErr) return { ok: false, message: linkErr };
      patch.operation_cost_id = operation_cost_id;
    }
  }
  if (due_date !== undefined) patch.due_date = due_date;
  if (amount !== undefined) patch.amount = amount;

  const { error } = await supabase
    .from("client_charge_disbursements")
    .update(patch)
    .eq("id", id);
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { id } };
}

export async function mcpMarkClientChargeDisbursementPaid(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = markPaidSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  const supabase = ctx.supabase ?? (await createServer());
  const { data: existing, error: readErr } = await supabase
    .from("client_charge_disbursements")
    .select("id, paid_at")
    .eq("id", parsed.data.disbursement_id)
    .maybeSingle();
  if (readErr) return { ok: false, message: readErr.message };
  if (!existing) return { ok: false, message: "Despesa não encontrada.", notFound: true };
  if (existing.paid_at) return { ok: false, message: "Despesa já paga." };

  const { error } = await supabase
    .from("client_charge_disbursements")
    .update({ paid_at: parsed.data.paid_at })
    .eq("id", parsed.data.disbursement_id);
  if (error) return { ok: false, message: error.message };
  return { ok: true, data: { id: parsed.data.disbursement_id } };
}