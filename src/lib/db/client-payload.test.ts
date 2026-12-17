import { describe, expect, it } from "vitest";
import { mergeClientRows } from "@/lib/db/client-payload";
import type { Database } from "@/lib/db/types";

const base: Database["public"]["Tables"]["clients"]["Row"] = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Cliente",
  slug: "cliente",
  notes: null,
  legal_name: "Razão",
  trade_name: null,
  person_type: "pj",
  profession: null,
  medical_specialty: null,
  marital_status: null,
  legal_representative_name: "Rep",
  legal_representative_role: "CEO",
  legal_representative_marital_status: null,
  journey_status: "ativo",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  archived_at: null,
};

describe("mergeClientRows", () => {
  it("nulls sensitive fields when no sensitive row", () => {
    const merged = mergeClientRows(base, null);
    expect(merged.cnpj).toBeNull();
    expect(merged.primary_contact_email).toBeNull();
    expect(merged.name).toBe("Cliente");
  });

  it("merges sensitive row for admin path", () => {
    const sensitive: Database["public"]["Tables"]["client_sensitive_contacts"]["Row"] =
      {
        client_id: base.id,
        cnpj: "12345678000199",
        cpf: null,
        inscricao_estadual: null,
        formal_email: null,
        primary_contact_name: "Nome",
        primary_contact_email: "a@b.com",
        primary_contact_phone: null,
        focal_point_name: null,
        focal_point_email: null,
        focal_point_phone: null,
        financial_contact_name: null,
        financial_contact_email: null,
        financial_contact_phone: null,
        legal_representative_cpf: null,
        legal_representative_email: null,
        address_street: null,
        address_number: null,
        address_complement: null,
        address_district: null,
        address_city: null,
        address_state: null,
        address_zip: null,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      };
    const merged = mergeClientRows(base, sensitive);
    expect(merged.cnpj).toBe("12345678000199");
    expect(merged.primary_contact_email).toBe("a@b.com");
  });
});