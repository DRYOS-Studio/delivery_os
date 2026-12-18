import { z } from "zod";

const optionalText = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : v),
  z.string().max(5000, "Máximo 5000 caracteres.").optional(),
);

const optionalUuid = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : v),
  z.string().uuid("UUID inválido.").optional(),
);

const optionalDate = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : v),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (YYYY-MM-DD).")
    .optional(),
);

const optionalUuidArray = z.preprocess(
  (v) => {
    if (v === undefined || v === null) return [];
    const arr = Array.isArray(v) ? v : [v];
    return arr.filter((x) => x !== "" && x !== null && x !== undefined);
  },
  z.array(z.string().uuid("UUID inválido.")).default([]),
);

const optionalTags = z.preprocess(
  (v) => (v === undefined || v === null ? undefined : v),
  z.array(z.string().trim().min(1).max(30, "Tag máx 30 caracteres.")).optional(),
);

/** Chaves padrão (testes e fallback sem banco). Inclui `waiting_client` do seed. */
export const DEFAULT_TASK_STATUS_KEYS = [
  "todo",
  "doing",
  "waiting_client",
  "blocked",
  "review",
  "done",
] as const;

export function taskStatusEnumFromKeys(keys: readonly string[]) {
  if (keys.length === 0) {
    return z.string().min(1, { message: "Status obrigatório." });
  }
  return z.enum(keys as [string, ...string[]], {
    message: "Status inválido.",
  });
}

export const taskStatusEnum = taskStatusEnumFromKeys(DEFAULT_TASK_STATUS_KEYS);

/** MCP/UI: slug configurável (validação de existência no catálogo é no handler). */
export const mcpTaskStatusKeySchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,62}$/, "Chave de status inválida.");

const taskDateOrderMessage = {
  message: "A data de início não pode ser depois do prazo.",
  path: ["start_date" as const],
};

export function taskFieldsSchemaWithStatusKeys(keys: readonly string[]) {
  return taskFieldsSchemaBase.extend({
    status: taskStatusEnumFromKeys(keys),
  });
}

export function taskSchemaWithStatusKeys(keys: readonly string[]) {
  return taskFieldsSchemaWithStatusKeys(keys)
    .refine(
      (d) => !d.start_date || !d.due_date || d.start_date <= d.due_date,
      taskDateOrderMessage,
    )
    .refine(
      (d) =>
        d.task_kind !== "design" ||
        Boolean(
          d.design_briefing?.trim() &&
            d.design_copy?.trim() &&
            d.design_format?.trim() &&
            d.design_dimensions?.trim() &&
            d.design_quantity &&
            d.design_reviewer_id,
        ),
      {
        message:
          "Preencha briefing, texto aprovado, formato, dimensões, quantidade e revisor do Design.",
        path: ["task_kind"],
      },
    );
}

/** Campos de tarefa sem refinamento — use para `.partial()` em updates (Zod proíbe `.partial()` em schemas com `.refine`). */
export const taskFieldsSchemaBase = z.object({
  task_kind: z.enum(["general", "design"]).default("general"),
  design_briefing: optionalText,
  design_copy: optionalText,
  design_format: optionalText,
  design_dimensions: optionalText,
  design_quantity: z.preprocess(v => v === "" || v == null ? undefined : v, z.coerce.number().int().min(1).max(1000).optional()),
  design_reviewer_id: optionalUuid,
  title: z
    .string()
    .trim()
    .min(3, "Mínimo 3 caracteres.")
    .max(200, "Máximo 200 caracteres."),
  description: optionalText,
  status: z.string().min(1, "Status obrigatório."),
  area_id: optionalUuid,
  assignee_person_ids: optionalUuidArray,
  parent_task_id: optionalUuid,
  start_date: optionalDate,
  due_date: optionalDate,
  tags: optionalTags,
  quick_win_id: optionalUuid,
  sla_incident_id: optionalUuid,
});

export const taskFieldsSchema = taskFieldsSchemaWithStatusKeys(
  DEFAULT_TASK_STATUS_KEYS,
);

export const taskSchema = taskSchemaWithStatusKeys(DEFAULT_TASK_STATUS_KEYS);

/** Update parcial: todos os campos opcionais, mesma regra de datas quando ambas presentes. */
export const taskUpdateFieldsSchema = taskFieldsSchema.partial().refine(
  (d) => !d.start_date || !d.due_date || d.start_date <= d.due_date,
  taskDateOrderMessage,
);

/** Update MCP/UI: mesmos campos parciais, sem `assignee_person_ids` (lista de assignees vem em campo separado). */
export const taskUpdateFieldsWithoutAssigneesSchema = taskFieldsSchema
  .omit({ assignee_person_ids: true })
  .partial()
  .refine(
    (d) => !d.start_date || !d.due_date || d.start_date <= d.due_date,
    taskDateOrderMessage,
  );

export type TaskInput = z.infer<typeof taskSchema>;
