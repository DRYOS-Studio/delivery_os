import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Testes textuais (padrão do repo). A prova comportamental roda em Postgres descartável:
// scripts/partner-commission-paid-pg-test.sh (caso Health, desfazer pagamento, portal, permissões).
const sql = readFileSync(
  join(
    process.cwd(),
    "supabase/migrations/20261202180000_partner_commission_paid_from_disbursements.sql",
  ),
  "utf8",
);

function fnBody(signatureStart: string): string {
  const i = sql.indexOf(signatureStart);
  expect(i, `função não encontrada: ${signatureStart}`).toBeGreaterThanOrEqual(0);
  const open = sql.indexOf("AS $$", i);
  const close = sql.indexOf("$$;", open + 5);
  return sql.slice(open, close);
}

const core = fnBody("CREATE OR REPLACE FUNCTION public._partner_commission_snapshot(");
const portal = fnBody("CREATE OR REPLACE FUNCTION public.partner_portal_snapshot(");
const admin = fnBody("CREATE OR REPLACE FUNCTION public.partner_portal_snapshot_for_admin(");

describe("migration 20261202180000 — pagamento da despesa no snapshot do parceiro", () => {
  it("é aditiva: sem DROP/ALTER TABLE/DELETE/UPDATE", () => {
    expect(sql).not.toMatch(/\bDROP\s+(FUNCTION|TABLE|POLICY|INDEX|TYPE)\b/i);
    expect(sql).not.toMatch(/\bALTER\s+TABLE\b/i);
    expect(sql).not.toMatch(/\bDELETE\s+FROM\b/i);
    expect(sql).not.toMatch(/^\s*UPDATE\s/im);
  });

  it("portal e ficha admin usam o mesmo núcleo (sem cópia divergente)", () => {
    expect(portal).toContain("public._partner_commission_snapshot(public.current_referral_partner_id()");
    expect(portal).toContain("public.is_partner()");
    expect(admin).toContain("public._partner_commission_snapshot(p_partner_id");
    expect(admin).toContain("public.is_admin()");
    expect(portal).not.toContain("client_charge_disbursements");
    expect(admin).not.toContain("client_charge_disbursements");
  });

  it("pago vem de client_charge_disbursements.paid_at e a linha expõe paidAt", () => {
    expect(core).toContain("FROM public.client_charge_disbursements d");
    expect(core).toContain(
      "CASE WHEN pd.paid_at IS NOT NULL THEN pd.amount ELSE 0::numeric END AS paid_amount",
    );
    expect(core).toContain("'paidAt', CASE WHEN l.paid_amount > 0 THEN l.paid_at ELSE NULL END");
  });

  it("parceiro da despesa também pode vir do custo de comissão da operação", () => {
    expect(core).toContain("LEFT JOIN public.operation_costs oc ON oc.id = d.operation_cost_id");
    expect(core).toContain("COALESCE(d.referral_partner_id, oc.referral_partner_id) = p_partner_id");
  });

  it("vencimento = dia do parceiro no mês seguinte ao mês em que o cliente pagou", () => {
    expect(core).toContain("date_trunc('month', cc.paid_at)::date AS generating_month");
    expect(core).toContain("public.partner_commission_payment_due_date(");
  });

  it("projeção legada: 6% fixos e só operações ativas", () => {
    expect(core).toMatch(/ofi\.monthly_recurring_revenue,\s*6::numeric/);
    expect(core).not.toContain("ofi.tax_rate_pct");
    expect(core).toContain("op.archived_at IS NULL");
    expect(core).toMatch(
      /op\.status IN \(\s*'em_construcao'[\s\S]*'em_operacao'[\s\S]*'janela_critica'/,
    );
  });

  it("núcleo não é executável direto por anon/authenticated", () => {
    expect(sql).toContain(
      "REVOKE ALL ON FUNCTION public._partner_commission_snapshot(uuid, integer) FROM anon, authenticated;",
    );
    expect(sql).toMatch(/_partner_commission_snapshot[\s\S]*SECURITY INVOKER/);
  });
});
