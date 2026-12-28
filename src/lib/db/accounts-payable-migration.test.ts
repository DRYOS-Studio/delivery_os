import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migrations = join(process.cwd(), "supabase/migrations");
const sql = readFileSync(
  join(migrations, "20261228200000_financial_clarity_pr2_accounts_payable.sql"),
  "utf8",
);

describe("migration 20261228200000 financial_clarity_pr2", () => {
  it("cria accounts_payable com RLS e índices idempotentes", () => {
    expect(sql).toContain("accounts_payable");
    expect(sql).toContain("accounts_payable_admin_all");
    expect(sql).toContain("uq_accounts_payable_op_cost_competence_active");
    expect(sql).toContain("uq_accounts_payable_tax_das_competence_active");
  });

  it("remove constraint de saldo inicial não negativo", () => {
    expect(sql).toContain(
      "DROP CONSTRAINT IF EXISTS chk_financial_settings_initial_balance_nonneg",
    );
  });
});