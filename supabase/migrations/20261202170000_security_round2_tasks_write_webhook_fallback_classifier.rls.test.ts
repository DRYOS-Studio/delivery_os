import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(
  join(dir, "20261202170000_security_round2_tasks_write_webhook_fallback_classifier.sql"),
  "utf8",
);

/** Trecho de `from` até a próxima ocorrência de `to` (exclusive). */
function slice(from: string, to: string, text = sql): string {
  const i = text.indexOf(from);
  expect(i, `início não encontrado: ${from}`).toBeGreaterThanOrEqual(0);
  const j = text.indexOf(to, i + from.length);
  expect(j, `fim não encontrado: ${to}`).toBeGreaterThan(i);
  return text.slice(i, j);
}

// Testes textuais (padrão do repo). A prova comportamental roda em Postgres descartável:
// scripts/access-hardening-pg-test.sh.
describe("migration 20261202170000 — escrita de tasks (A5)", () => {
  for (const [policy, next] of [
    ["CREATE POLICY tasks_scoped_insert", "DROP POLICY IF EXISTS tasks_scoped_update"],
    ["CREATE POLICY tasks_scoped_update", "DROP POLICY IF EXISTS tasks_scoped_delete"],
    ["CREATE POLICY tasks_scoped_delete", "-- ── WARN2"],
  ] as const) {
    it(`${policy.split(" ").pop()} exige can_see_operation no ramo de área e mantém area_id IS NULL`, () => {
      const block = slice(policy, next);
      expect(block).toContain("area_id IS NULL AND public.can_see_operation(operation_id)");
      expect(block).toMatch(
        /area_id IS NOT NULL[\s\S]*is_admin\(\)[\s\S]*can_see_operation\(operation_id\)[\s\S]*user_in_area\(area_id\)[\s\S]*area_can_reach_operation\(area_id, operation_id\)/,
      );
    });
  }
});

describe("migration 20261202170000 — fallback do webhook (A3)", () => {
  const fn = slice(
    "CREATE OR REPLACE FUNCTION public.resolve_operation_notification_webhook",
    "REVOKE EXECUTE",
  );
  it("fallback de operation_financials só para service_role/admin", () => {
    const fallback = fn.slice(fn.indexOf("CASE WHEN auth.role() = 'service_role' OR public.is_admin() THEN ("));
    expect(fallback).toContain("FROM public.operation_financials");
    expect(fn.indexOf("auth.role() = 'service_role' OR public.is_admin() THEN (")).toBeLessThan(
      fn.indexOf("FROM public.operation_financials"),
    );
  });
  it("item técnico da própria operação segue sob can_see_operation", () => {
    expect(fn).toMatch(/can_see_operation\(p_operation_id\)/);
    expect(fn).toContain("FROM public.client_tech_items");
  });
});

describe("migration 20261202170000 — classificador final (A1/A2)", () => {
  const start = "CREATE OR REPLACE FUNCTION public.is_sensitive_activity_event(";
  const header = slice(start, "AS $$");
  const body = slice(start, "$$;\n").slice(header.length);
  const lists = [...body.matchAll(/\(([a-z_|]+)\)/g)].map((m) => (m[1] ?? "").split("|"));

  it("não é SECURITY DEFINER (só o cabeçalho; o COMMENT também cita a expressão)", () => {
    expect(header).not.toMatch(/SECURITY DEFINER/i);
  });
  it("há duas listas (field_key e chaves jsonb) e ambas cobrem custo, cobrança e contato", () => {
    expect(lists.length).toBe(2);
    for (const list of lists) {
      for (const k of ["amount", "commission_percent", "paid_amount", "cnpj", "primary_contact_email", "monthly_recurring_revenue", "notification_webhook_url"]) {
        expect(list).toContain(k);
      }
    }
  });
  it("não inclui campos comuns visíveis ao membro", () => {
    for (const list of lists) {
      for (const k of ["name", "status", "title"]) {
        expect(list).not.toContain(k);
      }
    }
  });
});
