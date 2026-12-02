import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migrations = join(process.cwd(), "supabase/migrations");
const sql = readFileSync(
  join(migrations, "20261130130000_company_payables.sql"),
  "utf8",
);
const partnerDaySql = readFileSync(
  join(migrations, "20261130120200_partner_commission_payment_day.sql"),
  "utf8",
);

describe("migration 20261130130000_company_payables", () => {
  it("timestamp posterior a partner_commission_payment_day", () => {
    expect("20261130130000" > "20261130120200").toBe(true);
  });

  it("cria company_payables com RLS admin", () => {
    expect(sql).toContain("company_payables");
    expect(sql).toContain("is_admin()");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
  });

  it("due_date em client_charge_disbursements para outros", () => {
    expect(sql).toContain("client_charge_disbursements");
    expect(sql).toContain("due_date");
  });

  it("enum separado da migration de ADD VALUE", () => {
    expect(sql).not.toMatch(/ALTER TYPE[\s\S]*ADD VALUE[\s\S]*company_payables/);
  });
});

describe("migration 20261130120200 partner commission", () => {
  it("expõe partner_commission_payment_due_date", () => {
    expect(partnerDaySql).toContain("partner_commission_payment_due_date");
    expect(partnerDaySql).toContain("commission_payment_day");
  });
});