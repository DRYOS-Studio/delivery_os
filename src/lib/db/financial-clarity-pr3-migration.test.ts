import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(
    process.cwd(),
    "supabase/migrations/20261228210000_financial_clarity_pr3_dre_liabilities_asaas.sql",
  ),
  "utf8",
);

describe("migration PR3 financial clarity", () => {
  it("adiciona monthly_profit_goal", () => {
    expect(sql).toContain("monthly_profit_goal");
    expect(sql).toContain("DEFAULT 25000.00");
  });

  it("migra company_payables com legacy id", () => {
    expect(sql).toContain("legacy_company_payable_id");
    expect(sql).toContain("company_payables");
    expect(sql).toContain(
      "ON CONFLICT (legacy_company_payable_id) WHERE legacy_company_payable_id IS NOT NULL",
    );
    expect(sql).toContain("WHERE legacy_company_payable_id IS NOT NULL");
  });

  it("cria financial_liabilities e liability_id em accounts_payable", () => {
    expect(sql).toContain("financial_liabilities");
    expect(sql).toContain("uq_accounts_payable_liability_competence_active");
  });

  it("webhook asaas", () => {
    expect(sql).toContain("asaas_webhook_events");
    expect(sql).toContain("asaas_payment_id");
  });
});