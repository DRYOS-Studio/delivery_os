import type { Database } from "@/lib/db/types";
import { clientContractStatusSchema } from "@/lib/validators/client-contract";
import { z } from "zod";

type ClientContractUpdate = Database["public"]["Tables"]["client_contracts"]["Update"];

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data YYYY-MM-DD.")
  .nullable()
  .optional();

const money = z.union([z.number(), z.string()]).nullable().optional();

const contractDateRefine = (
  val: {
    start_date?: string | null | undefined;
    end_date?: string | null | undefined;
    first_billing_date?: string | null | undefined;
  },
  ctx: z.RefinementCtx,
) => {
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
};

/** Campos de contrato aceitos por MCP (JSON-native, sem transforms de form). */
export const clientContractMcpBodySchema = z
  .object({
    label: z.string().trim().min(2).max(200).describe("Rótulo/nome do contrato comercial"),
    monthly_value: money.describe("Valor mensal recorrente (número ou string)"),
    implementation_fee: money.describe("Taxa de implantação única"),
    implementation_fee_date: isoDate.describe(
      "Data da cobrança de implantação (competência/vencimento)",
    ),
    implementation_fee_paid: z.boolean().optional().describe("Taxa quitada (sem data de pagamento)"),
    currency: z.string().trim().max(8).optional().describe("Moeda ISO, default BRL"),
    reajuste_notes: z.string().max(2000).nullable().optional(),
    start_date: isoDate.describe("Onboarding / início do contrato"),
    first_billing_date: isoDate.describe("Primeira cobrança (calendário completo)"),
    end_date: isoDate,
    payment_day_of_month: z
      .number()
      .int()
      .min(1)
      .max(30)
      .nullable()
      .optional()
      .describe("Dia fixo mensal recorrente (1–30, meses curtos usam o último dia)"),
    status: clientContractStatusSchema.describe(
      "rascunho | aguardando_assinatura | em_teste | vigente | encerrada",
    ),
    notes: z.string().max(4000).nullable().optional(),
    operation_id: z
      .string()
      .uuid()
      .nullable()
      .optional()
      .describe("Operação do cliente; cobranças geradas herdam este vínculo"),
  })
  .superRefine(contractDateRefine);

export const createClientContractMcpSchema = clientContractMcpBodySchema.extend({
  client_id: z.string().uuid(),
});

/** Atualização MCP: campos opcionais (patch), sem .omit() no schema refinado (Zod 4). */
export const updateClientContractMcpSchema = z
  .object({
    contract_id: z.string().uuid(),
    label: z.string().trim().min(2).max(200).optional(),
    monthly_value: money,
    implementation_fee: money,
    implementation_fee_date: isoDate,
    implementation_fee_paid: z.boolean().optional(),
    currency: z.string().trim().max(8).optional(),
    reajuste_notes: z.string().max(2000).nullable().optional(),
    start_date: isoDate,
    first_billing_date: isoDate,
    end_date: isoDate,
    payment_day_of_month: z
      .number()
      .int()
      .min(1)
      .max(30)
      .nullable()
      .optional()
      .describe("Dia fixo mensal recorrente (1–30, meses curtos usam o último dia)"),
    status: clientContractStatusSchema.optional(),
    notes: z.string().max(4000).nullable().optional(),
    operation_id: z.string().uuid().nullable().optional(),
  })
  .superRefine(contractDateRefine)
  .refine(
    (d) =>
      Object.keys(d).some(
        (k) => k !== "contract_id" && d[k as keyof typeof d] !== undefined,
      ),
    { message: "Informe ao menos um campo além de contract_id." },
  );

export function coerceContractMoney(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const trimmed = String(v).trim();
  if (trimmed === "") return null;
  const n = Number(trimmed.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export type ClientContractMcpBody = z.infer<typeof clientContractMcpBodySchema>;

export function clientContractFieldsToDbPatch(
  d: z.infer<typeof updateClientContractMcpSchema>,
): ClientContractUpdate {
  const patch: ClientContractUpdate = {};
  if (d.label !== undefined) patch.label = d.label;
  if (d.monthly_value !== undefined) {
    patch.monthly_value = coerceContractMoney(d.monthly_value);
  }
  if (d.implementation_fee !== undefined) {
    patch.implementation_fee = coerceContractMoney(d.implementation_fee);
  }
  if (d.implementation_fee_paid !== undefined) {
    patch.implementation_fee_paid = d.implementation_fee_paid;
  }
  if (d.implementation_fee_date !== undefined) {
    patch.implementation_fee_date = d.implementation_fee_date;
  }
  if (d.currency !== undefined) {
    patch.currency = (d.currency ?? "BRL").trim() || "BRL";
  }
  if (d.reajuste_notes !== undefined) patch.reajuste_notes = d.reajuste_notes;
  if (d.start_date !== undefined) patch.start_date = d.start_date;
  if (d.first_billing_date !== undefined) {
    patch.first_billing_date = d.first_billing_date;
  }
  if (d.end_date !== undefined) patch.end_date = d.end_date;
  if (d.payment_day_of_month !== undefined) {
    patch.payment_day_of_month = d.payment_day_of_month;
  }
  if (d.status !== undefined) patch.status = d.status;
  if (d.notes !== undefined) patch.notes = d.notes;
  if (d.operation_id !== undefined) patch.operation_id = d.operation_id;
  return patch;
}

export function clientContractMcpToRow(
  clientId: string,
  d: ClientContractMcpBody,
  uploadedBy: string,
  file?: {
    storage_path: string | null;
    filename: string | null;
    mime_type: string | null;
    size_bytes: number;
  },
) {
  return {
    client_id: clientId,
    label: d.label,
    monthly_value: coerceContractMoney(d.monthly_value),
    implementation_fee: coerceContractMoney(d.implementation_fee),
    implementation_fee_date: d.implementation_fee_date ?? null,
    implementation_fee_paid: d.implementation_fee_paid ?? false,
    currency: (d.currency ?? "BRL").trim() || "BRL",
    reajuste_notes: d.reajuste_notes ?? null,
    start_date: d.start_date ?? null,
    first_billing_date: d.first_billing_date ?? null,
    end_date: d.end_date ?? null,
    payment_day_of_month: d.payment_day_of_month ?? null,
    status: d.status,
    notes: d.notes ?? null,
    operation_id: d.operation_id ?? null,
    storage_path: file?.storage_path ?? null,
    filename: file?.filename ?? null,
    mime_type: file?.mime_type ?? null,
    size_bytes: file?.size_bytes ?? 0,
    uploaded_by: uploadedBy,
  };
}
