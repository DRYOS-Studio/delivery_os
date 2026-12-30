import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migrations = join(process.cwd(), "supabase/migrations");
const v2Sql = readFileSync(
  join(migrations, "20261230130000_partner_commission_rules_v2.sql"),
  "utf8",
);
const snapshotSql = readFileSync(
  join(migrations, "20261230130100_partner_commission_snapshot_v2.sql"),
  "utf8",
);

describe("migration 20261230130000 partner_commission_rules_v2", () => {
  it("define virada atômica e recálculo de pendentes", () => {
    expect(v2Sql).toContain("activate_partner_commission_rules_v2");
    expect(v2Sql).toContain("p_conversions jsonb DEFAULT '[]'::jsonb");
    expect(v2Sql).toContain(
      "GRANT EXECUTE ON FUNCTION public.activate_partner_commission_rules_v2(jsonb)",
    );
    expect(v2Sql).toContain("partner_commission_rules_v2_activated");
    expect(v2Sql).toContain("partner_commission_activation_authorized");
    expect(v2Sql).toContain("partner_commission_privileged_session");
    expect(v2Sql).toContain("DROP FUNCTION IF EXISTS public.partner_commission_try_sync_lock");
    expect(v2Sql).not.toContain(
      "GRANT EXECUTE ON FUNCTION public.partner_commission_try_sync_lock",
    );
    expect(v2Sql).toContain(
      "recalculate_pending_partner_commission_disbursements_for_cost",
    );
    expect(v2Sql).toContain("commission_mode");
    expect(v2Sql).toContain("fixed_monthly");
    expect(v2Sql).toContain("_partner_commission_pending_disbursement_amount");
    expect(v2Sql).toContain("paid_at IS NULL");
    expect(v2Sql).toContain("reference_tax_pct");
    expect(v2Sql).not.toMatch(
      /GRANT EXECUTE ON FUNCTION public\.activate_partner_commission_rules_v2\(uuid\[\]\)/,
    );
  });

  it("não recalcula repasses pagos na ativação", () => {
    expect(v2Sql).toMatch(/paid_at IS NULL[\s\S]*operation_cost_id IS NOT NULL/);
  });

  it("índice de unicidade fixo por custo e competência", () => {
    expect(v2Sql).toContain("uq_ccd_fixed_commission_cost_competence");
  });
});

describe("migration 20261230130100 partner_commission_snapshot_v2", () => {
  it("exclui custo fixo da projeção legada e usa função de amount", () => {
    expect(snapshotSql).toContain(
      "commission_mode IS DISTINCT FROM 'fixed_monthly'",
    );
    expect(snapshotSql).toContain("_partner_commission_amount_for_cost");
  });
});