"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, err, ok } from "@/lib/actions/_types";
import { requireAdminAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import {
  generateLiabilityPayableForMonth,
  insertFinancialLiability,
  updateFinancialLiability,
} from "@/lib/db/queries/financial-liabilities";
import { competenceMonthFromYm } from "@/lib/utils/competence-month";
import { z } from "zod";

const kindEnum = z.enum([
  "emprestimo",
  "parcelamento_imposto",
  "cartao_parcelado",
  "fornecedor",
  "outro",
]);

const createSchema = z.object({
  name: z.string().min(2).max(200),
  creditor: z.string().min(1).max(200),
  kind: kindEnum,
  original_amount: z.coerce.number().positive(),
  remaining_balance: z.coerce.number().min(0),
  installment_amount: z.coerce.number().positive().optional(),
  due_day: z.coerce.number().int().min(1).max(31).optional(),
  notes: z.string().max(4000).optional(),
});

export async function createFinancialLiabilityAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = createSchema.safeParse({
    name: formData.get("name"),
    creditor: formData.get("creditor"),
    kind: formData.get("kind"),
    original_amount: formData.get("original_amount"),
    remaining_balance: formData.get("remaining_balance"),
    installment_amount: formData.get("installment_amount") || undefined,
    due_day: formData.get("due_day") || undefined,
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const supabase = await createServer();
  try {
    const row = await insertFinancialLiability(
      {
        name: parsed.data.name,
        creditor: parsed.data.creditor,
        kind: parsed.data.kind,
        original_amount: parsed.data.original_amount,
        remaining_balance: parsed.data.remaining_balance,
        monthly_interest_rate: null,
        total_installments: null,
        remaining_installments: null,
        installment_amount: parsed.data.installment_amount ?? null,
        due_day: parsed.data.due_day ?? null,
        start_date: null,
        status: "ativo",
        notes: parsed.data.notes ?? null,
      },
      supabase,
    );
    revalidatePath("/admin/financeiro");
    return ok({ id: row.id });
  } catch (e) {
    return err(e instanceof Error ? e.message : "Falha ao criar passivo.");
  }
}

export async function generateLiabilityPayableAction(
  liabilityId: string,
  competenceYm: string,
): Promise<ActionResult<{ createdId: string | null }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;
  if (!/^\d{4}-\d{2}$/.test(competenceYm)) {
    return err("Competência inválida (use AAAA-MM).");
  }

  const supabase = await createServer();
  try {
    const result = await generateLiabilityPayableForMonth(
      liabilityId,
      competenceMonthFromYm(competenceYm),
      supabase,
    );
    revalidatePath("/admin/financeiro");
    if (result.skippedReason === "already_exists") {
      return ok({ createdId: null });
    }
    return ok({ createdId: result.createdId });
  } catch (e) {
    return err(e instanceof Error ? e.message : "Falha ao gerar parcela.");
  }
}

export async function markLiabilityQuitadoAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = await createServer();
  try {
    await updateFinancialLiability(
      id,
      { status: "quitado", remaining_balance: 0 },
      supabase,
    );
    revalidatePath("/admin/financeiro");
    return ok({ id });
  } catch (e) {
    return err(e instanceof Error ? e.message : "Falha ao atualizar.");
  }
}