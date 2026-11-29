import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(
    process.cwd(),
    "supabase/migrations/20261130140100_client_contracts_payment_day_30.sql",
  ),
  "utf8",
);

describe("migration 20261130140100_client_contracts_payment_day_30", () => {
  it("timestamp posterior a 20261130140000", () => {
    expect("20261130140100" > "20261130140000").toBe(true);
  });

  it("recria chk_client_contracts_payment_day com limite 1–30", () => {
    expect(sql).toContain("DROP CONSTRAINT IF EXISTS chk_client_contracts_payment_day");
    expect(sql).toContain("ADD CONSTRAINT chk_client_contracts_payment_day");
    expect(sql).toContain("payment_day_of_month <= 30");
    expect(sql).not.toContain("<= 28");
  });
});