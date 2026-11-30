import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
import {
  getReferralPartner,
  listReferralPartners,
} from "@/lib/db/queries/referral-partners";
import {
  mcpRequireAdmin,
  type McpHandlerContext,
  type McpToolResult,
} from "@/lib/mcp/tools/shared";
import { z } from "zod";

const paymentDaySchema = z
  .number()
  .int()
  .min(1, "Dia entre 1 e 30.")
  .max(30, "Dia entre 1 e 30.")
  .nullable()
  .optional();

const createPartnerSchema = z.object({
  name: z.string().trim().min(2).max(200),
  email: z
    .string()
    .trim()
    .email()
    .max(320)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v === "" ? undefined : v)),
  notes: z.string().trim().max(1000).optional(),
  commission_payment_day: paymentDaySchema,
});

const updatePartnerSchema = createPartnerSchema
  .partial()
  .extend({
    partner_id: z.string().uuid(),
  })
  .refine((d) => Object.keys(d).length > 1, {
    message: "Informe ao menos um campo além de partner_id.",
  });

function serializePartner(p: Awaited<ReturnType<typeof listReferralPartners>>[number]) {
  return {
    id: p.id,
    name: p.name,
    email: p.email,
    notes: p.notes,
    commission_payment_day: p.commissionPaymentDay,
    profile_id: p.profileId,
    created_at: p.createdAt,
  };
}

export async function mcpListReferralPartners(
  ctx: McpHandlerContext,
  _args: Record<string, unknown>,
): Promise<McpToolResult<{ partners: unknown[] }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  try {
    const supabase = ctx.supabase ?? (await createServer());
    const partners = await listReferralPartners(supabase);
    return { ok: true, data: { partners: partners.map(serializePartner) } };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao listar parceiros.",
    };
  }
}

export async function mcpGetReferralPartner(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ partner: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const partnerId =
    typeof args.partner_id === "string" ? args.partner_id.trim() : "";
  if (!partnerId) return { ok: false, message: "partner_id obrigatório." };
  try {
    const supabase = ctx.supabase ?? (await createServer());
    const partner = await getReferralPartner(partnerId, supabase);
    if (!partner || partner.archivedAt) {
      return { ok: false, message: "Parceiro não encontrado.", notFound: true };
    }
    return { ok: true, data: { partner: serializePartner(partner) } };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao buscar parceiro.",
    };
  }
}

export async function mcpCreateReferralPartner(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string; partner: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = createPartnerSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  const supabase = ctx.supabase ?? (await createServer());
  const { data, error } = await supabase
    .from("referral_partners")
    .insert({
      name: parsed.data.name,
      email: parsed.data.email ?? null,
      notes: parsed.data.notes ?? null,
      commission_payment_day: parsed.data.commission_payment_day ?? null,
    })
    .select("id")
    .single();
  if (error) return { ok: false, message: error.message };
  const partner = await getReferralPartner(data.id, supabase);
  return {
    ok: true,
    data: {
      id: data.id,
      partner: partner ? serializePartner(partner) : { id: data.id },
    },
  };
}

export async function mcpUpdateReferralPartner(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ id: string; partner: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = updatePartnerSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  const { partner_id, ...fields } = parsed.data;
  const patch: Database["public"]["Tables"]["referral_partners"]["Update"] = {};
  if (fields.name !== undefined) patch.name = fields.name;
  if (fields.email !== undefined) patch.email = fields.email || null;
  if (fields.notes !== undefined) patch.notes = fields.notes ?? null;
  if (fields.commission_payment_day !== undefined) {
    patch.commission_payment_day = fields.commission_payment_day;
  }
  const supabase = ctx.supabase ?? (await createServer());
  const { data, error } = await supabase
    .from("referral_partners")
    .update(patch)
    .eq("id", partner_id)
    .is("archived_at", null)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, message: error.message };
  if (!data) return { ok: false, message: "Parceiro não encontrado.", notFound: true };
  const partner = await getReferralPartner(partner_id, supabase);
  return {
    ok: true,
    data: {
      id: partner_id,
      partner: partner ? serializePartner(partner) : { id: partner_id },
    },
  };
}