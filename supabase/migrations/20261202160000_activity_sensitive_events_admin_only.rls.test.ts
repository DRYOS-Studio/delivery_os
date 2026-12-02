import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = dirname(fileURLToPath(import.meta.url));
const read = (f: string) => readFileSync(join(dir, f), "utf8");
const a = read("20261202160000_activity_sensitive_events_admin_only.sql");
const b = read("20261202160100_scope_webhook_tech_items_tasks.sql");

// Testes textuais (padrão do repo). A prova comportamental roda em Postgres descartável:
// ver evidências do candidato (tests/a1a2.sql e tests/a3a4a5.sql).
describe("migration 20261202160000 activity sensitive events admin-only (A1/A2)", () => {
  it("policy de leitura exige admin OU evento não sensível e mantém o escopo do assunto", () => {
    expect(a).toContain("CREATE POLICY activity_events_scoped_select");
    expect(a).toMatch(/can_read_activity_subject\(subject_type, subject_id\)[\s\S]*is_admin\(\)[\s\S]*NOT public\.is_sensitive_activity_event/);
  });
  it("não reescreve a trilha: sem UPDATE/DELETE em activity_events", () => {
    expect(a).not.toMatch(/(UPDATE|DELETE FROM)\s+public\.activity_events/i);
  });
  it("classificador cobre financeiro e contatos e não é SECURITY DEFINER", () => {
    for (const k of ["monthly_recurring_revenue", "notification_webhook_url", "operation_financials", "cnpj", "primary_contact_email", "primary_contact_name"]) {
      expect(a).toContain(`('${k}')`);
    }
    // Só o cabeçalho da definição (até `AS $$`); o COMMENT também cita "SECURITY DEFINER".
    const start = a.indexOf("CREATE OR REPLACE FUNCTION public.is_sensitive_activity_event(");
    expect(start).toBeGreaterThanOrEqual(0);
    const end = a.indexOf("AS $$", start);
    expect(end).toBeGreaterThan(start);
    expect(a.slice(start, end)).not.toMatch(/SECURITY DEFINER/i);
  });
});

describe("migration 20261202160100 webhook/tech items/tasks scope (A3/A4/A5)", () => {
  it("A3: webhook só para service_role, admin ou can_see_operation", () => {
    expect(b).toMatch(/auth\.role\(\) = 'service_role'[\s\S]*is_admin\(\)[\s\S]*can_see_operation\(p_operation_id\)/);
  });
  it("A4: item com operation_id exige can_see_operation daquela operação", () => {
    expect(b).toMatch(/operation_id IS NOT NULL[\s\S]*can_see_operation\(client_tech_items\.operation_id\)/);
  });
  it("A5 (leitura): tarefa de área exige can_see_operation; escrita está em 20261202170000", () => {
    expect(b).toMatch(/can_see_operation\(operation_id\)[\s\S]*user_in_area\(area_id\)[\s\S]*area_can_reach_operation/);
  });
});
