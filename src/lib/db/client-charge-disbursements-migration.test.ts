import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migrations = join(process.cwd(), "supabase/migrations");
const ccdSql = readFileSync(
  join(migrations, "20261130120000_client_charge_disbursements.sql"),
  "utf8",
);
const portalSql = readFileSync(
  join(migrations, "20261130120100_partner_portal_charge_disbursements.sql"),
  "utf8",
);

describe("migration 20261130120000_client_charge_disbursements", () => {
  it("tabela com RLS admin + parceiro só SELECT do próprio vínculo", () => {
    expect(ccdSql).toContain("client_charge_disbursements");
    expect(ccdSql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(ccdSql).toContain("ccd_admin_all");
    expect(ccdSql).toContain("ccd_partner_self_select");
    expect(ccdSql).toContain("referral_partner_id = public.current_referral_partner_id()");
  });

  it("outros não aceita referral_partner_id", () => {
    expect(ccdSql).toContain("chk_ccd_outros_no_partner");
  });
});

describe("migration 20261130120100_partner_portal_charge_disbursements", () => {
  it("anti-duplicação: payout manual sem source_charge_disbursement_id", () => {
    expect(portalSql).toContain("source_charge_disbursement_id");
    expect(portalSql).toContain("uq_partner_payouts_source_ccd");
    expect(portalSql).toContain("clients_with_receipt_commission");
    expect(portalSql).toMatch(
      /source_charge_disbursement_id IS NULL[\s\S]*manual_paid/,
    );
  });

  it("portal prioriza recebimento_comissao", () => {
    expect(portalSql).toContain("recebimento_comissao");
    expect(portalSql).toContain("client_charge_disbursements");
  });

  it("RPC admin exige is_admin", () => {
    expect(portalSql).toContain("partner_portal_snapshot_for_admin");
    expect(portalSql).toMatch(/partner_portal_snapshot_for_admin[\s\S]*is_admin\(\)/);
  });
});