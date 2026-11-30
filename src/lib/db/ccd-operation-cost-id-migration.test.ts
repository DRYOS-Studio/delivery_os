import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(
    import.meta.dirname,
    "../../../supabase/migrations/20261130210000_ccd_operation_cost_id.sql",
  ),
  "utf8",
);

describe("migration 20261130210000_ccd_operation_cost_id", () => {
  it("adiciona FK e unique por cobrança+custo", () => {
    expect(sql).toContain("operation_cost_id");
    expect(sql).toContain("uq_ccd_charge_operation_cost");
  });
});