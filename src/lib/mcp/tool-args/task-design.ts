import { z } from "zod";
import { mcpTaskStatusKeySchema, taskFieldsSchemaBase } from "@/lib/validators/task";

/** Alias português somente no contrato de entrada; persistência continua general. */
export const mcpTaskKind = z.enum(["general", "geral", "design"]).transform(v => v === "geral" ? "general" : v);
export const DESIGN_KEYS = ["design_briefing", "design_copy", "design_format", "design_dimensions", "design_quantity", "design_reviewer_id"] as const;
export const mcpRegisterDesignDeliverySchema = z.object({
  task_id: z.string().uuid(),
  delivery_url: z.string().max(2000).regex(/^https?:\/\/[^\s<>"]+$/i, "Informe link http/https sem espaços.").nullable().optional(),
  delivery_description: z.string().trim().min(1).max(5000).nullable().optional(),
  note: z.string().max(2000).nullable().optional(),
  idempotency_key: z.string().min(8).max(200).optional(),
}).strict().refine(d => Boolean(d.delivery_url || d.delivery_description), { message: "Informe link ou descrição da entrega." });
export const mcpDesignPatchFields = {
  task_kind: mcpTaskKind.optional(),
  design_briefing: z.string().trim().min(1).max(5000).nullable().optional(),
  design_copy: z.string().trim().min(1).max(5000).nullable().optional(),
  design_format: z.string().trim().min(1).max(5000).nullable().optional(),
  design_dimensions: z.string().trim().min(1).max(5000).nullable().optional(),
  design_quantity: z.number().int().min(1).max(1000).nullable().optional(),
  design_reviewer_id: z.string().uuid().nullable().optional(),
};

export const mcpTaskCreateFields = taskFieldsSchemaBase
  .extend({
    status: mcpTaskStatusKeySchema.default("todo"),
    ...mcpDesignPatchFields,
    task_kind: mcpTaskKind.default("general"),
  })
  .refine(
    (d) =>
      d.task_kind === "design" || !DESIGN_KEYS.some((k) => d[k] !== undefined),
    {
      message:
        "Campos design_* exigem task_kind design; não são descartados em tarefa Geral.",
    },
  );

export type McpTaskCreateFields = z.infer<typeof mcpTaskCreateFields>;
