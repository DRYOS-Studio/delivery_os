import { z } from "zod";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a data no formato AAAA-MM-DD.");

export const financialSettingsSchema = z.object({
  initial_cash_balance: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => {
      if (v === undefined || v === "") return null;
      const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
      return Number.isFinite(n) ? n : null;
    })
    .refine((n) => n === null || n >= 0, "Saldo inicial não pode ser negativo."),
  initial_cash_date: z
    .union([isoDate, z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  notes: z
    .string()
    .max(4000)
    .optional()
    .transform((v) => (v && v.trim() !== "" ? v.trim() : null)),
});