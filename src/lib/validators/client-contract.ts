import { z } from "zod";

export const clientContractStatusSchema = z.enum([
  "rascunho",
  "aguardando_assinatura",
  "em_teste",
  "vigente",
  "encerrada",
]);

function emptyToNull(s: string | undefined): string | null {
  const t = (s ?? "").trim();
  return t === "" ? null : t;
}

export const clientContractFormSchema = z
  .object({
  label: z.string().trim().min(2, "Rótulo obrigatório.").max(200),
  operation_id: z.preprocess(
    (v) =>
      v === null || v === undefined || v === ""
        ? null
        : String(v).trim(),
    z.union([z.string().uuid("Operação inválida."), z.null()]),
  ),
  monthly_value: z
    .string()
    .optional()
    .transform((s) => (s == null || s.trim() === "" ? null : Number(s)))
    .refine((n) => n === null || Number.isFinite(n), "Valor inválido.")
    .refine((n) => n === null || n >= 0, "Valor não pode ser negativo."),
  implementation_fee: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => {
      if (v === undefined || v === "") return null;
      const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
      return Number.isFinite(n) ? n : null;
    })
    .refine((n) => n === null || n >= 0, "Taxa de implantação não pode ser negativa."),
  currency: z.string().trim().default("BRL"),
  reajuste_notes: z
    .string()
    .optional()
    .transform(emptyToNull)
    .pipe(z.string().max(2000).nullable()),
  start_date: z
    .string()
    .optional()
    .transform(emptyToNull)
    .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()),
  first_billing_date: z
    .string()
    .optional()
    .transform(emptyToNull)
    .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()),
  implementation_fee_date: z
    .string()
    .optional()
    .transform(emptyToNull)
    .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()),
  implementation_fee_paid: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => {
      if (v === undefined || v === "") return false;
      if (typeof v === "boolean") return v;
      const s = v.trim().toLowerCase();
      return s === "true" || s === "1" || s === "sim" || s === "yes";
    }),
  end_date: z
    .string()
    .optional()
    .transform(emptyToNull)
    .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()),
  payment_day_of_month: z
    .string()
    .optional()
    .transform((s) => (s == null || s.trim() === "" ? null : Number(s)))
    .refine(
      (n) => n === null || (Number.isInteger(n) && n >= 1 && n <= 30),
      "Dia de pagamento entre 1 e 30.",
    ),
  status: clientContractStatusSchema,
  notes: z
    .string()
    .optional()
    .transform(emptyToNull)
    .pipe(z.string().max(4000).nullable()),
  })
  .superRefine((val, ctx) => {
    if (val.start_date && val.end_date && val.end_date < val.start_date) {
      ctx.addIssue({
        code: "custom",
        message: "Data fim antes da data início.",
        path: ["end_date"],
      });
    }
    if (
      val.start_date &&
      val.first_billing_date &&
      val.first_billing_date < val.start_date
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Primeira cobrança deve ser ≥ data de início (onboarding).",
        path: ["first_billing_date"],
      });
    }
  });

export type ClientContractFormOutput = z.infer<typeof clientContractFormSchema>;
