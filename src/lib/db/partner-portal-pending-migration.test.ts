import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(
    process.cwd(),
    "docs/migrations-pending/20261231140000_partner_portal_indicators_extension.sql",
  ),
  "utf8",
);

describe("migration pendente portal parceiro", () => {
  it("corrige próximo pagamento com data em São Paulo", () => {
    expect(sql).toContain("v_sp_today");
    expect(sql).toContain("payment_due_date >= v_sp_today");
    expect(sql).toContain("America/Sao_Paulo");
  });

  it("expõe metadados de comissão sem GRANT em operation_financials ao cliente", () => {
    expect(sql).toContain("commissionHeadline");
    expect(sql).toContain("recurringCommissionEstimate");
    expect(sql).not.toMatch(
      /GRANT\s+SELECT\s+ON\s+public\.operation_financials\s+TO\s+authenticated/i,
    );
  });

  it("helpers revogam execução de anon", () => {
    expect(sql).toContain(
      "REVOKE ALL ON FUNCTION public._partner_portal_recurring_commission_estimate(uuid) FROM anon",
    );
  });
});