import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migrations = join(process.cwd(), "supabase/migrations");
const partnerRoleSql = readFileSync(
  join(migrations, "20261129155900_add_partner_role.sql"),
  "utf8",
);
const sql = readFileSync(
  join(migrations, "20261129160000_referral_partners_portal.sql"),
  "utf8",
);

describe("migration 20261129155900_add_partner_role", () => {
  it("só adiciona o enum partner (transação separada do portal)", () => {
    expect(partnerRoleSql).toContain("ADD VALUE IF NOT EXISTS 'partner'");
    expect(sql).not.toContain("ADD VALUE IF NOT EXISTS 'partner'");
    expect(sql).toContain("20261129155900_add_partner_role.sql");
  });
});

const adminSnapshotSql = readFileSync(
  join(migrations, "20261129180000_partner_portal_snapshot_admin.sql"),
  "utf8",
);

describe("migration 20261129180000_partner_portal_snapshot_admin", () => {
  it("histórico PR #230 — impl legado sem disbursements (supersedida)", () => {
    expect(adminSnapshotSql).toContain("_partner_portal_snapshot_impl");
    expect(adminSnapshotSql).not.toContain("client_charge_disbursements");
    expect(adminSnapshotSql).not.toContain("ALTER TYPE");
  });
});

const reconcileSql = readFileSync(
  join(migrations, "20261130140000_partner_portal_snapshot_reconcile.sql"),
  "utf8",
);

describe("migration 20261130140000_partner_portal_snapshot_reconcile", () => {
  it("reaplica lógica canônica e remove impl legado", () => {
    expect(reconcileSql).toContain(
      "DROP FUNCTION IF EXISTS public._partner_portal_snapshot_impl",
    );
    expect(reconcileSql).toContain("client_charge_disbursements");
    expect(reconcileSql).toContain("nextPayment");
    expect(reconcileSql).toContain("partner_commission_payment_due_date");
    expect(reconcileSql).toContain("partner_portal_snapshot_for_admin");
  });
});

describe("migration 20261129160000_referral_partners_portal", () => {
  it("isola can_see_operation para parceiros", () => {
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.is_partner()");
    expect(sql).toContain("NOT public.is_partner()");
  });

  it("RLS: parceiro só vê o próprio id", () => {
    expect(sql).toContain("referral_partners_self_select");
    expect(sql).toContain("current_referral_partner_id()");
    expect(sql).toContain("partner_referrals_self_select");
    expect(sql).toContain("partner_id = public.current_referral_partner_id()");
    expect(sql).toContain("partner_payouts_self_select");
  });

  it("reaproveita custos com referral_partner_id", () => {
    expect(sql).toContain("operation_costs.referral_partner_id");
    expect(sql).toContain("client_acquisition_costs.referral_partner_id");
    expect(sql).toContain("comissoes");
    expect(sql).toContain("comissao_indicacao");
  });

  it("RPC do portal não concede SELECT em financeiro", () => {
    expect(sql).toContain("partner_portal_snapshot");
    expect(sql).toMatch(/SECURITY DEFINER[\s\S]*operation_financials/);
    expect(sql).not.toMatch(
      /GRANT\s+SELECT\s+ON\s+public\.operation_financials\s+TO\s+authenticated/i,
    );
  });

  it("políticas admin nas três tabelas do módulo", () => {
    expect(sql).toContain("referral_partners_admin_all");
    expect(sql).toContain("partner_referrals_admin_all");
    expect(sql).toContain("partner_payouts_admin_all");
  });
});