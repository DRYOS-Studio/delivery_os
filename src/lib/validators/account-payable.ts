import { z } from "zod";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a data no formato AAAA-MM-DD.");

const ym = z
  .string()
  .regex(/^\d{4}-\d{2}$/, "Use competência no formato AAAA-MM.");

export const accountPayableCategory = z.enum([
  "ferramentas",
  "servicos",
  "time",
  "impostos",
  "outros",
]);

export const accountPayableKind = z.enum([
  "operation_cost",
  "tool_subscription",
  "contractor",
  "tax_das",
  "other",
]);

export const accountPayableStatus = z.enum(["prevista", "paga", "cancelada"]);

export const createAccountPayableSchema = z
  .object({
    description: z.string().trim().min(2).max(500),
    category: accountPayableCategory,
    kind: accountPayableKind,
    competence_month: z.union([isoDate, ym]).transform((v) =>
      v.length === 7 ? `${v}-01` : v,
    ),
    due_date: isoDate,
    amount: z.coerce.number().positive("Valor deve ser positivo."),
    operation_id: z
      .string()
      .uuid()
      .optional()
      .nullable()
      .transform((v) => v ?? null),
    operation_cost_id: z
      .string()
      .uuid()
      .optional()
      .nullable()
      .transform((v) => v ?? null),
    notes: z
      .string()
      .max(4000)
      .optional()
      .transform((v) => (v && v.trim() !== "" ? v.trim() : null)),
  });

export const updateAccountPayableSchema = z
  .object({
    description: z.string().trim().min(2).max(500).optional(),
    category: accountPayableCategory.optional(),
    kind: accountPayableKind.optional(),
    competence_month: z
      .union([isoDate, ym])
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v.length === 7 ? `${v}-01` : v,
      ),
    due_date: isoDate.optional(),
    amount: z.coerce.number().positive().optional(),
    operation_id: z.union([z.string().uuid(), z.null()]).optional(),
    operation_cost_id: z.union([z.string().uuid(), z.null()]).optional(),
    notes: z.union([z.string().max(4000), z.null()]).optional(),
    status: z.literal("cancelada").optional(),
  })
  .refine(
    (val) =>
      val.description !== undefined ||
      val.category !== undefined ||
      val.kind !== undefined ||
      val.competence_month !== undefined ||
      val.due_date !== undefined ||
      val.amount !== undefined ||
      val.operation_id !== undefined ||
      val.operation_cost_id !== undefined ||
      val.notes !== undefined ||
      val.status !== undefined,
    { message: "Informe ao menos um campo para atualizar." },
  );

export const markAccountPayablePaidSchema = z.object({
  paid_at: isoDate,
  paid_amount: z.coerce.number().positive("Valor pago deve ser positivo."),
});

export const generateMonthlyPayablesSchema = z.object({
  competence_month: z.union([isoDate, ym]).transform((v) =>
    v.length === 7 ? `${v}-01` : v,
  ),
  include_das: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === undefined || v === true || v === "true" || v === "1"),
});

export const listAccountsPayableFiltersSchema = z.object({
  competence_month: z.union([isoDate, ym]).optional(),
  status: accountPayableStatus.optional(),
  category: accountPayableCategory.optional(),
});

export const mcpUpdateAccountPayableSchema = updateAccountPayableSchema.extend({
  payable_id: z.string().uuid(),
});

export const mcpDeleteAccountPayableSchema = z.object({
  payable_id: z.string().uuid(),
  confirm: z.literal(true),
});