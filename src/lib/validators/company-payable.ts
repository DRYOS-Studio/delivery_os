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

const optionalNotes = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    if (v === null) return null;
    const t = v.trim();
    return t === "" ? null : t;
  });

export const patchCompanyPayableMcpSchema = z
  .object({
    payable_id: z.string().uuid(),
    description: z.string().trim().min(1).max(500).optional(),
    category: companyPayableCategory.optional(),
    amount: z.coerce.number().positive("Valor deve ser positivo.").optional(),
    due_date: isoDate.optional(),
    notes: optionalNotes,
    client_id: z.union([z.string().uuid("UUID inválido."), z.null()]).optional(),
    operation_id: z
      .union([z.string().uuid("UUID inválido."), z.null()])
      .optional(),
    recurrence_monthly: z
      .union([z.boolean(), z.string()])
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v === true || v === "true" || v === "1",
      ),
  })
  .refine(
    (val) =>
      val.description !== undefined ||
      val.category !== undefined ||
      val.amount !== undefined ||
      val.due_date !== undefined ||
      val.notes !== undefined ||
      val.client_id !== undefined ||
      val.operation_id !== undefined ||
      val.recurrence_monthly !== undefined,
    { message: "Informe ao menos um campo para atualizar." },
  );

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

export const mcpDeleteCompanyPayableSchema = z
  .object({
    payable_id: z.string().uuid(),
    confirm: z.literal(true),
    idempotency_key: z.string().min(8).max(200).optional(),
  })
  .strict();