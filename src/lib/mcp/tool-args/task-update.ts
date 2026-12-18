import { mcpTaskStatusKeySchema } from "@/lib/validators/task";
import { z } from "zod";
import { mcpDesignPatchFields } from "@/lib/mcp/tool-args/task-design";
import {
  mcpClearableDate,
  mcpClearableStringArray,
  mcpClearableText,
  mcpClearableUuid,
  mcpClearableUuidList,
} from "@/lib/mcp/tool-args/clearable";

const taskDateOrderMessage = {
  message: "A data de início não pode ser depois do prazo.",
  path: ["start_date" as const],
};

/** Schema MCP `update_task`: partial com null explícito para limpar FKs/datas/listas. */
export const mcpUpdateTaskSchema = z
  .object({
    task_id: z.string().uuid(),
    title: z.string().trim().min(3).max(200).optional(),
    ...mcpDesignPatchFields,
    description: mcpClearableText(5000),
    status: mcpTaskStatusKeySchema.optional(),
    area_id: mcpClearableUuid(),
    frente_id: z.string().uuid().optional(),
    parent_task_id: mcpClearableUuid(),
    start_date: mcpClearableDate(),
    due_date: mcpClearableDate(),
    tags: mcpClearableStringArray(),
    quick_win_id: mcpClearableUuid(),
    sla_incident_id: mcpClearableUuid(),
    assignee_person_ids: mcpClearableUuidList(),
    idempotency_key: z.string().min(8).max(200).optional(),
  })
  .strict()
  .refine(
    (d) => {
      if (d.start_date === undefined || d.due_date === undefined) return true;
      if (d.start_date === null || d.due_date === null) return true;
      return d.start_date <= d.due_date;
    },
    taskDateOrderMessage,
  );

export const mcpDeleteTaskSchema = z
  .object({
    task_id: z.string().uuid(),
    confirm: z.literal(true),
    idempotency_key: z.string().min(8).max(200).optional(),
  })
  .strict();

export type McpUpdateTaskInput = z.infer<typeof mcpUpdateTaskSchema>;
export type McpDeleteTaskInput = z.infer<typeof mcpDeleteTaskSchema>;
