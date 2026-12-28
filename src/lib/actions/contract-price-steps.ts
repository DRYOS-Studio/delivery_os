"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, err, ok } from "@/lib/actions/_types";
import { requireAdminAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import { upsertContractPriceStep } from "@/lib/db/queries/contract-price-steps";
import { z } from "zod";

const schema = z.object({
  effective_from: z.string().min(7),
  monthly_amount: z.coerce.number().positive(),
  notes: z.string().max(500).optional(),
});

export async function upsertContractPriceStepAction(
  contractId: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const ymRaw = String(formData.get("effective_from") ?? "");
  const parsed = schema.safeParse({
    effective_from: ymRaw.length === 7 ? `${ymRaw}-01` : ymRaw,
    monthly_amount: formData.get("monthly_amount"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  const supabase = await createServer();
  try {
    const row = await upsertContractPriceStep(
      {
        contractId,
        effectiveFromYm: parsed.data.effective_from.slice(0, 7),
        monthlyAmount: parsed.data.monthly_amount,
        notes: parsed.data.notes ?? null,
      },
      supabase,
    );
    revalidatePath(`/clients`);
    return ok({ id: row.id });
  } catch (e) {
    return err(e instanceof Error ? e.message : "Falha ao salvar degrau.");
  }
}