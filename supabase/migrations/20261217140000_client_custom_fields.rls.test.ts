import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("client custom fields migration", () => {
  it("define tabelas, RLS e validação de valor", () => {
    const sql = readFileSync(
      join(
        process.cwd(),
        "supabase/migrations/20261217140000_client_custom_fields.sql",
      ),
      "utf8",
    );
    expect(sql).toContain("client_custom_field_definitions");
    expect(sql).toContain("client_custom_field_values");
    expect(sql).toContain("client_custom_field_definitions_admin_all");
    expect(sql).toContain("client_custom_field_values_member_select");
    expect(sql).toContain("validate_client_custom_field_value");
    expect(sql).toContain("guard_client_custom_field_definition_immutable");
    expect(sql).toContain("field_key e field_type são imutáveis");
    expect(sql).toContain("NOTIFY pgrst, 'reload schema'");
  });
});