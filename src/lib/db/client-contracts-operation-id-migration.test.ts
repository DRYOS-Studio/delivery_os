import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(
    process.cwd(),
    "supabase/migrations/20261130220000_client_contracts_operation_id.sql",
  ),
  "utf8",
);

describe("migration 20261130220000_client_contracts_operation_id", () => {
  it("adiciona operation_id com FK e validação de mesmo client_id", () => {
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS operation_id");
    expect(sql).toContain("fk_client_contracts_operation");
    expect(sql).toContain("trg_client_contracts_operation_same_client");
    expect(sql).toContain("o.client_id = NEW.client_id");
  });
});