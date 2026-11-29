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