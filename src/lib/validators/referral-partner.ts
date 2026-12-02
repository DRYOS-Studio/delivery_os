import { z } from "zod";

const optionalPaymentDay = z.preprocess(
  (v) => (v === null || v === undefined || v === "" ? undefined : Number(v)),
  z.coerce
    .number()
    .int("Dia deve ser inteiro.")
    .min(1, "Dia entre 1 e 30.")
    .max(30, "Dia entre 1 e 30.")
    .optional(),
);

export const referralPartnerFormSchema = z.object({
  name: z.string().trim().min(2, "Nome obrigatório.").max(200),
  email: z
    .string()
    .trim()
    .email("E-mail inválido.")
    .max(320)
    .optional()
    .or(z.literal("")),
  notes: z.string().trim().max(1000).optional(),
  commission_payment_day: optionalPaymentDay,
});

export const updateReferralPartnerFormSchema = referralPartnerFormSchema.extend({
  partner_id: z.string().uuid(),
});

export const partnerReferralFormSchema = z.object({
  partner_id: z.string().uuid(),
  client_id: z.string().uuid(),
  operation_id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal(""))
    .transform((v) => (v === "" ? undefined : v)),
  notes: z.string().trim().max(500).optional(),
});

export const invitePartnerFormSchema = z.object({
  partner_id: z.string().uuid(),
  email: z.string().trim().email("E-mail inválido.").max(320),
  name: z.string().trim().min(1, "Nome obrigatório.").max(200),
});

export const partnerPayoutFormSchema = z.object({
  partner_id: z.string().uuid(),
  client_id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal(""))
    .transform((v) => (v === "" ? undefined : v)),
  competence: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Competência inválida."),
  amount: z.coerce.number().positive("Valor deve ser maior que zero."),
  paid_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data de pagamento inválida."),
  notes: z.string().trim().max(500).optional(),
});