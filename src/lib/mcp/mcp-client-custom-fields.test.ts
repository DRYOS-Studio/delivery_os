import { describe, expect, it } from "vitest";
import { MCP_TOOL_DEFINITIONS } from "@/lib/mcp/tools/registry";

describe("client custom fields MCP tools", () => {
  const names = new Set(MCP_TOOL_DEFINITIONS.map((t) => t.name));

  it("registra ferramentas de definição e valores", () => {
    expect(names.has("list_client_custom_field_definitions")).toBe(true);
    expect(names.has("create_client_custom_field_definition")).toBe(true);
    expect(names.has("update_client_custom_field_definition")).toBe(true);
    expect(names.has("archive_client_custom_field_definition")).toBe(true);
    expect(names.has("set_client_custom_field_values")).toBe(true);
  });
});