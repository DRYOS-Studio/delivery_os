"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, err, ok } from "@/lib/actions/_types";
import { requireAdminAction } from "@/lib/auth/server";
import { upsertFinancialSettings } from "@/lib/db/queries/financial-settings";
import { financialSettingsSchema } from "@/lib/validators/financial-settings";

export async function updateFinancialSettingsAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = financialSettingsSchema.safeParse({
    initial_cash_balance: formData.get("initial_cash_balance"),
    initial_cash_date: formData.get("initial_cash_date"),
    monthly_profit_goal: formData.get("monthly_profit_goal"),
    notes: formData.get("notes") ?? undefined,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }

  try {
    const row = await upsertFinancialSettings({
      initialCashBalance: parsed.data.initial_cash_balance,
      initialCashDate: parsed.data.initial_cash_date,
      monthlyProfitGoal: parsed.data.monthly_profit_goal,
      notes: parsed.data.notes,
    });
    revalidatePath("/admin/financeiro");
    revalidatePath("/admin/dashboard");
    return ok({ id: row.id });
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "Falha ao salvar configurações.";
    return err(message);
  }
}