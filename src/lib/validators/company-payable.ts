import { z } from "zod";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a data no formato AAAA-MM-DD.");

export const companyPayableCategory = z.enum([
  "ferramentas",
  "servicos",
  "time",
  "impostos",
  "outros",
]);

export const createCompanyPayableSchema = z.object({
  description: z.string().trim().min(1).max(500),
  category: companyPayableCategory,
  amount: z.coerce.number().positive("Valor deve ser positivo."),
  due_date: isoDate,
  notes: z
    .string()
    .max(4000)
    .optional()
    .transform((v) => (v && v.trim() !== "" ? v.trim() : null)),
  client_id: z
    .string()
    .uuid()
    .optional()
    .nullable()
    .transform((v) => v ?? null),
  operation_id: z
    .string()
    .uuid()
    .optional()
    .nullable()
    .transform((v) => v ?? null),
  recurrence_monthly: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === "true" || v === "1"),
});

export const updateCompanyPayableSchema = createCompanyPayableSchema;

export const markCompanyPayablePaidSchema = z.object({
  paid_at: isoDate,
  paid_amount: z.coerce.number().positive("Valor pago deve ser positivo."),
  payment_method: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const updateDisbursementDueDateSchema = z.object({
  disbursement_id: z.string().uuid(),
  due_date: isoDate,
});