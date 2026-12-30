import { z } from "zod";

const money = z
  .string()
  .trim()
  .min(1, "Informe o valor.")
  .transform((s) => Number(s.replace(",", ".")))
  .pipe(z.number().positive("Valor deve ser maior que zero."));

const optionalUuid = z.preprocess(
  (v) => (v === null || v === undefined || v === "" ? undefined : String(v).trim()),
  z.string().uuid("Parceiro inválido.").optional(),
);

export const upsertClientChargeDisbursementSchema = z.object({
  client_charge_id: z.string().uuid(),
  client_id: z.string().uuid(),
  category: z.enum(["comissao", "outros"]),
  amount: money,
  description: z.string().trim().max(200).optional(),
  referral_partner_id: optionalUuid,
});

export const markChargeDisbursementPaidSchema = z.object({
  disbursement_id: z.string().uuid(),
  paid_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida."),
});

export const deleteChargeDisbursementSchema = z.object({
  disbursement_id: z.string().uuid(),
});

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a data no formato AAAA-MM-DD.");

const optionalCostId = z.preprocess(
  (v) => {
    if (v === undefined) return undefined;
    if (v === null || v === "") return null;
    return String(v).trim();
  },
  z.union([z.string().uuid("Custo inválido."), z.null()]).optional(),
);

export const updateClientChargeDisbursementSchema = z
  .object({
    disbursement_id: z.string().uuid(),
    operation_cost_id: optionalCostId,
    due_date: isoDate.optional(),
    amount: money.optional(),
  })
  .superRefine((val, ctx) => {
  if (
    val.operation_cost_id === undefined &&
    val.due_date === undefined &&
    val.amount === undefined
  ) {
    ctx.addIssue({
      code: "custom",
      message: "Informe ao menos um campo para atualizar.",
    });
  }
});