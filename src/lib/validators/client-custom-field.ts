import { z } from "zod";

export const CLIENT_CUSTOM_FIELD_TYPES = [
  "text",
  "long_text",
  "number",
  "currency",
  "date",
  "select",
  "multi_select",
  "url",
] as const;

export type ClientCustomFieldType = (typeof CLIENT_CUSTOM_FIELD_TYPES)[number];

const fieldKeySchema = z
  .string()
  .trim()
  .regex(
    /^[a-z][a-z0-9_]{0,63}$/,
    "Chave em snake_case: minúsculas, números e _; começa com letra.",
  );

const optionsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, "Opção vazia.")
      .max(120, "Opção muito longa (máx. 120)."),
  )
  .min(1, "Informe ao menos uma opção.")
  .max(100, "Máximo 100 opções.");

export const clientCustomFieldDefinitionCreateSchema = z
  .object({
    field_key: fieldKeySchema,
    label: z.string().trim().min(1, "Label obrigatório.").max(120),
    field_type: z.enum(CLIENT_CUSTOM_FIELD_TYPES),
    options: optionsSchema.optional(),
    sort_order: z.coerce.number().int().min(-1000).max(10000).optional(),
    is_required: z.boolean().optional(),
    visible_to_members: z.boolean().optional(),
    show_in_registration: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    const needsOptions =
      data.field_type === "select" || data.field_type === "multi_select";
    if (needsOptions && (!data.options || data.options.length === 0)) {
      ctx.addIssue({
        code: "custom",
        message: "Seleção exige lista de opções.",
        path: ["options"],
      });
    }
    if (!needsOptions && data.options && data.options.length > 0) {
      ctx.addIssue({
        code: "custom",
        message: "Opções só se aplicam a seleção.",
        path: ["options"],
      });
    }
  });

export const clientCustomFieldDefinitionUpdateSchema = z.object({
  label: z.string().trim().min(1).max(120).optional(),
  options: optionsSchema.optional(),
  sort_order: z.coerce.number().int().min(-1000).max(10000).optional(),
  is_required: z.boolean().optional(),
  visible_to_members: z.boolean().optional(),
  show_in_registration: z.boolean().optional(),
});

export type ClientCustomFieldDefinitionCreateInput = z.infer<
  typeof clientCustomFieldDefinitionCreateSchema
>;

export type ClientCustomFieldDefinitionUpdateInput = z.infer<
  typeof clientCustomFieldDefinitionUpdateSchema
>;

export type ClientCustomFieldDefinitionRow = {
  id: string;
  field_key: string;
  label: string;
  field_type: ClientCustomFieldType;
  options: string[] | null;
  sort_order: number;
  is_required: boolean;
  visible_to_members: boolean;
  show_in_registration: boolean;
  archived_at: string | null;
};

/** Valor nativo após validação (string, number ou string[]). */
export type ClientCustomFieldNativeValue = string | number | string[];