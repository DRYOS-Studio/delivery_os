import { z } from "zod";
import { mcpTaskStatusKeySchema } from "@/lib/validators/task";

const optionalText = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : v),
  z.string().max(5000, "Máximo 5000 caracteres.").optional(),
);

const optionalTags = z.preprocess(
  (v) => {
    if (v === undefined || v === null || v === "") return undefined;
    if (typeof v === "string") {
      const parts = v
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      return parts.length ? parts : undefined;
    }
    return v;
  },
  z.array(z.string().trim().min(1).max(40)).optional(),
);

const nullableTaskStatusKey = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : v),
  mcpTaskStatusKeySchema.nullable(),
);

export const taskTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Mínimo 3 caracteres.")
    .max(200, "Máximo 200 caracteres."),
  description: optionalText,
  category: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : v),
    z.string().trim().max(80, "Máximo 80 caracteres.").optional(),
  ),
  tags: optionalTags,
});

export const taskTemplateItemSchema = z.object({
  id: z.string().uuid().optional(),
  clientKey: z.string().min(1).max(64).optional(),
  parentClientKey: z.string().min(1).max(64).nullable().optional(),
  parent_item_id: z.string().uuid().nullable().optional(),
  title: z
    .string()
    .trim()
    .min(3, "Mínimo 3 caracteres.")
    .max(200, "Máximo 200 caracteres."),
  description: optionalText,
  task_kind: z.enum(["general", "design"]).default("general"),
  due_offset_days: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : v),
    z.coerce.number().int().min(0).max(3660).nullable(),
  ),
  sort_order: z.coerce.number().int().min(0).max(10000),
  default_status: nullableTaskStatusKey,
});

export const taskTemplateItemsPayloadSchema = z.object({
  items: z.array(taskTemplateItemSchema).max(200),
});

export const previewApplyTaskTemplateSchema = z.object({
  template_id: z.string().uuid(),
  operation_id: z.string().uuid(),
  frente_id: z.string().uuid(),
  client_label: z.string().trim().max(200).optional(),
  base_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data base inválida (YYYY-MM-DD)."),
  check_existing_root_tasks: z.boolean().optional(),
});

export const applyTaskTemplateSchema = z.object({
  template_id: z.string().uuid(),
  operation_id: z.string().uuid(),
  frente_id: z.string().uuid(),
  client_label: z.string().trim().max(200).optional(),
  base_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data base inválida (YYYY-MM-DD).")
    .optional(),
  default_assignee_person_id: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : v),
    z.string().uuid().nullable(),
  ),
  finalize_intake: z.boolean().optional(),
  items: z
    .array(
      z.object({
        item_id: z.string().uuid(),
        title: z.string().trim().min(3).max(200),
        description: z.string().max(5000).nullable().optional(),
        due_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .nullable()
          .optional(),
        status: mcpTaskStatusKeySchema,
      }),
    )
    .min(1)
    .max(200),
});

export type TaskTemplateItemInput = z.infer<typeof taskTemplateItemSchema>;
export type ApplyTaskTemplateInput = z.infer<typeof applyTaskTemplateSchema>;