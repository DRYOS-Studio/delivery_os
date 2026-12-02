import { z } from "zod";

export const MCP_IDEMPOTENCY_PROPERTY = {
  idempotency_key: {
    type: "string",
    description: "Chave idempotente (8–200 caracteres) para deduplicar retries de escrita.",
    minLength: 8,
    maxLength: 200,
  },
} as const;

export type McpJsonSchemaOptions = {
  /** Quando false, tools/list e o parser Zod (.strict()) rejeitam campos desconhecidos. */
  additionalProperties?: boolean;
};

/**
 * Converte Zod MCP-facing (sem transforms) para JSON Schema publicado em tools/list.
 * Por padrão additionalProperties: true — parsers sem .strict() ignoram extras.
 */
export function mcpInputSchemaFromZod(
  schema: z.ZodType,
  options?: McpJsonSchemaOptions,
): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { unrepresentable: "any", io: "input" }) as {
    properties?: Record<string, unknown>;
    required?: string[];
  };
  const properties = { ...(json.properties ?? {}), ...MCP_IDEMPOTENCY_PROPERTY };
  const required = json.required ?? [];
  const additionalProperties = options?.additionalProperties ?? true;
  return {
    type: "object",
    properties,
    ...(required.length > 0 ? { required } : {}),
    additionalProperties,
  };
}
