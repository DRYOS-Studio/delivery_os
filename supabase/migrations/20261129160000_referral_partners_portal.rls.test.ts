import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(
  join(dir, "20261129160000_referral_partners_portal.sql"),
  "utf8",
);

describe("migration 20261129160000_referral_partners_portal", () => {
  it("adiciona papel partner e isola can_see_operation", () => {
    expect(sql).toContain("ADD VALUE IF NOT EXISTS 'partner'");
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