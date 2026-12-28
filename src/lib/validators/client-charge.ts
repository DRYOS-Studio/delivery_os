import { z } from "zod";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a data no formato AAAA-MM-DD.");

const discountKind = z.enum(["none", "fixed", "percent"]);

const gatewayFeeField = z
  .union([z.string(), z.number()])
  .optional()
  .transform((v) => {
    if (v === undefined || v === "") return null;
    const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
    return Number.isFinite(n) ? n : null;
  })
  .refine((n) => n === null || n >= 0, "Taxa do gateway não pode ser negativa.");

export const markClientChargePaidSchema = z.object({
  paid_at: isoDate,
  paid_amount: z.coerce.number().positive("Valor pago deve ser positivo."),
  payment_method: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  gateway_fee: gatewayFeeField,
  settled_at: z
    .union([isoDate, z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  net_received: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => {
      if (v === undefined || v === "") return undefined;
      const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
      return Number.isFinite(n) ? n : undefined;
    }),
});

export const generateClientChargesSchema = z.object({
  contract_id: z.string().uuid(),
  months_ahead: z.coerce
    .number()
    .int()
    .min(1)
    .max(36)
    .optional()
    .default(12),
});

/** Formulário de edição (todos os campos de valor obrigatórios). */
export const updateClientChargeSchema = z
  .object({
    amount: z.coerce.number().positive("Valor bruto deve ser positivo."),
    due_date: isoDate,
    competence: isoDate.optional(),
    notes: z
      .string()
      .max(4000)
      .optional()
      .transform((v) => (v && v.trim() !== "" ? v.trim() : null)),
    discount_kind: discountKind,
    discount_input: z
      .union([z.string(), z.number()])
      .optional()
      .transform((v) => {
        if (v === undefined || v === "") return null;
        const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
        return Number.isFinite(n) ? n : null;
      }),
    status: z.enum(["prevista", "emitida"]).optional(),
    operation_id: z
      .string()
      .uuid()
      .nullable()
      .optional(),
    gateway_fee: gatewayFeeField,
    settled_at: z
      .union([isoDate, z.literal(""), z.null()])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    net_received: z
      .union([z.string(), z.number()])
      .optional()
      .transform((v) => {
        if (v === undefined || v === "") return null;
        const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
        return Number.isFinite(n) ? n : null;
      }),
  })
  .superRefine((val, ctx) => {
    if (val.discount_kind !== "none" && (val.discount_input === null || val.discount_input <= 0)) {
      ctx.addIssue({
        code: "custom",
        message: "Informe o valor do desconto.",
        path: ["discount_input"],
      });
    }
    if (
      val.competence &&
      val.due_date &&
      val.due_date < val.competence
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Vencimento deve ser ≥ competência.",
        path: ["due_date"],
      });
    }
  });

/** Patch parcial (MCP e APIs que não enviam todos os campos). */
export const updateClientChargePatchSchema = z
  .object({
    amount: z.coerce.number().positive("Valor bruto deve ser positivo.").optional(),
    due_date: isoDate.optional(),
    competence: isoDate.optional(),
    notes: z
      .string()
      .max(4000)
      .nullable()
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v && v.trim() !== "" ? v.trim() : null,
      ),
    discount_kind: discountKind.optional(),
    discount_input: z
      .union([z.string(), z.number()])
      .nullable()
      .optional()
      .transform((v) => {
        if (v === undefined) return undefined;
        if (v === null || v === "") return null;
        const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
        return Number.isFinite(n) ? n : null;
      }),
    status: z.enum(["prevista", "emitida"]).optional(),
    operation_id: z.string().uuid().nullable().optional(),
    gateway_fee: z.number().min(0).nullable().optional(),
    settled_at: isoDate.nullable().optional(),
    net_received: z.number().min(0).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (Object.keys(val).length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "Informe ao menos um campo para atualizar.",
      });
    }
    if (
      val.discount_kind !== undefined &&
      val.discount_kind !== "none" &&
      (val.discount_input === null || val.discount_input === undefined || val.discount_input <= 0)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Informe o valor do desconto.",
        path: ["discount_input"],
      });
    }
    if (
      val.competence &&
      val.due_date &&
      val.due_date < val.competence
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Vencimento deve ser ≥ competência.",
        path: ["due_date"],
      });
    }
  });

const chargeTypeSchema = z.enum(["mensalidade", "implantacao", "avulsa"]);

export const createClientChargeSchema = z
  .object({
    client_id: z.string().uuid(),
    client_contract_id: z.string().uuid().nullable().optional(),
    operation_id: z.string().uuid().nullable().optional(),
    charge_type: chargeTypeSchema,
    competence: isoDate,
    due_date: isoDate,
    amount: z.coerce.number().positive("Valor deve ser positivo."),
    notes: z.string().max(4000).nullable().optional(),
    discount_kind: discountKind.optional().default("none"),
    discount_input: z.number().min(0).nullable().optional(),
    paid_at: isoDate.nullable().optional(),
    paid_amount: z.coerce.number().positive().nullable().optional(),
    payment_method: z.string().trim().max(80).nullable().optional(),
    gateway_fee: z.number().min(0).nullable().optional(),
    settled_at: isoDate.nullable().optional(),
    net_received: z.number().min(0).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.due_date < val.competence) {
      ctx.addIssue({
        code: "custom",
        message: "Vencimento deve ser ≥ competência.",
        path: ["due_date"],
      });
    }
    const hasPaidAt = val.paid_at != null;
    const hasPaidAmount = val.paid_amount != null && val.paid_amount > 0;
    if (hasPaidAt !== hasPaidAmount) {
      ctx.addIssue({
        code: "custom",
        message: "paid_at e paid_amount devem ser informados juntos.",
        path: ["paid_amount"],
      });
    }
  });

export const undoClientChargePaymentSchema = z.object({
  clear_all: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === "true" || v === "1"),
  new_paid_amount: z.coerce.number().min(0).optional(),
});