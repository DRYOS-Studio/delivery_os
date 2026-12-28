import { z } from "zod";
import { createServer } from "@/lib/db/client";
import { loadDreCompetenceSummary } from "@/lib/db/queries/dre-competence-summary";
import { loadRealCashFlowSummary } from "@/lib/db/queries/real-cash-flow-summary";
import {
  deleteContractPriceStep,
  listContractPriceSteps,
  upsertContractPriceStep,
} from "@/lib/db/queries/contract-price-steps";
import {
  generateLiabilityPayableForMonth,
  getFinancialLiability,
  insertFinancialLiability,
  listFinancialLiabilities,
  updateFinancialLiability,
} from "@/lib/db/queries/financial-liabilities";
import { competenceMonthFromYm } from "@/lib/utils/competence-month";
import {
  mcpRequireAdmin,
  type McpHandlerContext,
  type McpToolResult,
} from "@/lib/mcp/tools/shared";

const uuid = z.string().uuid();

export async function mcpGetRealCashFlowSummary(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ summary: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const asOf =
    typeof args.as_of === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.as_of)
      ? args.as_of
      : undefined;
  try {
    const supabase = ctx.supabase ?? (await createServer());
    const summary = await loadRealCashFlowSummary(asOf, supabase);
    return { ok: true, data: { summary } };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao carregar caixa.",
    };
  }
}

export async function mcpListFinancialLiabilities(
  ctx: McpHandlerContext,
  _args: Record<string, unknown>,
): Promise<McpToolResult<{ liabilities: unknown[] }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  try {
    const supabase = ctx.supabase ?? (await createServer());
    const rows = await listFinancialLiabilities(supabase);
    return {
      ok: true,
      data: {
        liabilities: rows.map((r) => ({
          id: r.id,
          name: r.name,
          creditor: r.creditor,
          kind: r.kind,
          remaining_balance: r.remainingBalance,
          status: r.status,
          installment_amount: r.installmentAmount,
          due_day: r.dueDay,
        })),
      },
    };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao listar passivos.",
    };
  }
}

const liabilityCreateSchema = z.object({
  name: z.string().min(2).max(200),
  creditor: z.string().min(1).max(200),
  kind: z.enum([
    "emprestimo",
    "parcelamento_imposto",
    "cartao_parcelado",
    "fornecedor",
    "outro",
  ]),
  original_amount: z.number().positive(),
  remaining_balance: z.number().min(0),
  monthly_interest_rate: z.number().min(0).optional().nullable(),
  total_installments: z.number().int().min(0).optional().nullable(),
  remaining_installments: z.number().int().min(0).optional().nullable(),
  installment_amount: z.number().positive().optional().nullable(),
  due_day: z.number().int().min(1).max(31).optional().nullable(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  notes: z.string().max(4000).optional().nullable(),
});

export async function mcpCreateFinancialLiability(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ liability: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const parsed = liabilityCreateSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
    };
  }
  try {
    const supabase = ctx.supabase ?? (await createServer());
    const row = await insertFinancialLiability(
      {
        name: parsed.data.name,
        creditor: parsed.data.creditor,
        kind: parsed.data.kind,
        original_amount: parsed.data.original_amount,
        remaining_balance: parsed.data.remaining_balance,
        monthly_interest_rate: parsed.data.monthly_interest_rate ?? null,
        total_installments: parsed.data.total_installments ?? null,
        remaining_installments: parsed.data.remaining_installments ?? null,
        installment_amount: parsed.data.installment_amount ?? null,
        due_day: parsed.data.due_day ?? null,
        start_date: parsed.data.start_date ?? null,
        status: "ativo",
        notes: parsed.data.notes ?? null,
      },
      supabase,
    );
    return { ok: true, data: { liability: row } };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao criar passivo.",
    };
  }
}

export async function mcpUpdateFinancialLiability(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ liability: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const idParsed = uuid.safeParse(args.id);
  if (!idParsed.success) {
    return { ok: false, message: "id inválido." };
  }
  const patch: Record<string, unknown> = {};
  for (const key of [
    "name",
    "creditor",
    "kind",
    "remaining_balance",
    "installment_amount",
    "due_day",
    "status",
    "notes",
  ] as const) {
    if (args[key] !== undefined) patch[key] = args[key];
  }
  try {
    const supabase = ctx.supabase ?? (await createServer());
    const row = await updateFinancialLiability(idParsed.data, patch, supabase);
    return { ok: true, data: { liability: row } };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao atualizar passivo.",
    };
  }
}

export async function mcpGenerateLiabilityPayables(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ result: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const liabilityId = uuid.safeParse(args.liability_id);
  const ym =
    typeof args.competence_month === "string"
      ? args.competence_month.slice(0, 7)
      : null;
  if (!liabilityId.success || !ym || !/^\d{4}-\d{2}$/.test(ym)) {
    return { ok: false, message: "liability_id e competence_month (AAAA-MM) obrigatórios." };
  }
  try {
    const supabase = ctx.supabase ?? (await createServer());
    const liability = await getFinancialLiability(liabilityId.data, supabase);
    if (!liability) return { ok: false, message: "Passivo não encontrado." };
    const result = await generateLiabilityPayableForMonth(
      liabilityId.data,
      competenceMonthFromYm(ym),
      supabase,
    );
    return { ok: true, data: { result } };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao gerar parcela.",
    };
  }
}

export async function mcpListContractPriceSteps(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ steps: unknown[] }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const contractId = uuid.safeParse(args.contract_id);
  if (!contractId.success) {
    return { ok: false, message: "contract_id inválido." };
  }
  try {
    const supabase = ctx.supabase ?? (await createServer());
    const steps = await listContractPriceSteps(contractId.data, supabase);
    return { ok: true, data: { steps } };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao listar degraus.",
    };
  }
}

export async function mcpUpsertContractPriceStep(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ step: unknown }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const contractId = uuid.safeParse(args.contract_id);
  const ym = typeof args.effective_from === "string" ? args.effective_from.slice(0, 7) : null;
  const amount = typeof args.monthly_amount === "number" ? args.monthly_amount : NaN;
  if (!contractId.success || !ym || !Number.isFinite(amount) || amount <= 0) {
    return { ok: false, message: "contract_id, effective_from e monthly_amount obrigatórios." };
  }
  try {
    const supabase = ctx.supabase ?? (await createServer());
    const step = await upsertContractPriceStep(
      {
        contractId: contractId.data,
        effectiveFromYm: ym,
        monthlyAmount: amount,
        notes: typeof args.notes === "string" ? args.notes : null,
      },
      supabase,
    );
    return { ok: true, data: { step } };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao salvar degrau.",
    };
  }
}

export async function mcpDeleteContractPriceStep(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<{ ok: true }>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;
  const id = uuid.safeParse(args.id);
  if (!id.success) return { ok: false, message: "id inválido." };
  try {
    const supabase = ctx.supabase ?? (await createServer());
    await deleteContractPriceStep(id.data, supabase);
    return { ok: true, data: { ok: true } };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "Falha ao remover degrau.",
    };
  }
}