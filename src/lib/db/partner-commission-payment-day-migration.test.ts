import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(
    process.cwd(),
    "supabase/migrations/20261130120200_partner_commission_payment_day.sql",
  ),
  "utf8",
);

describe("migration 20261130120200_partner_commission_payment_day", () => {
  it("coluna commission_payment_day com check 1–31", () => {
    expect(sql).toContain("commission_payment_day smallint");
    expect(sql).toContain("chk_referral_partners_commission_payment_day");
  });

  it("função de vencimento mês seguinte ao fato gerador", () => {
    expect(sql).toContain("partner_commission_payment_due_date");
    expect(sql).toContain("generating_month");
    expect(sql).toContain("date_trunc('month', cc.paid_at)");
  });

  it("RPC expõe dueDate e nextPayment", () => {
    expect(sql).toContain("'dueDate'");
    expect(sql).toContain("next_pay");
    expect(sql).toContain("'nextPayment'");
  });
});