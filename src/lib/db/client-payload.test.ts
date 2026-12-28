import { describe, expect, it } from "vitest";
import {
  clientDetailToClientOutput,
  clientSensitivePatchFromOutput,
  mergeClientRows,
  splitClientFormPayload,
} from "@/lib/db/client-payload";
import type { ClientOutput } from "@/lib/validators/client";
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
  onboarding_d0: null,
  intake_hold_reason: null,
  intake_held_at: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  archived_at: null,
};

const sensitiveRow: Database["public"]["Tables"]["client_sensitive_contacts"]["Row"] =
  {
    client_id: base.id,
    cnpj: "12345678000199",
    cpf: "12345678901",
    inscricao_estadual: null,
    formal_email: "formal@dryos.io",
    primary_contact_name: "Nome",
    primary_contact_email: "a@b.com",
    primary_contact_phone: null,
    focal_point_name: "Maria Focal",
    focal_point_email: "focal@dryos.io",
    focal_point_phone: "11999999999",
    financial_contact_name: "Fin",
    financial_contact_email: "fin@dryos.io",
    financial_contact_phone: null,
    legal_representative_cpf: "10987654321",
    legal_representative_email: "rep@dryos.io",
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

describe("mergeClientRows", () => {
  it("nulls sensitive fields when no sensitive row", () => {
    const merged = mergeClientRows(base, null);
    expect(merged.cnpj).toBeNull();
    expect(merged.primary_contact_email).toBeNull();
    expect(merged.name).toBe("Cliente");
  });

  it("merges sensitive row for admin path", () => {
    const merged = mergeClientRows(base, sensitiveRow);
    expect(merged.cnpj).toBe("12345678000199");
    expect(merged.primary_contact_email).toBe("a@b.com");
    expect(merged.focal_point_name).toBe("Maria Focal");
  });
});

describe("splitClientFormPayload / clientSensitivePatchFromOutput", () => {
  const partialForm: ClientOutput = {
    name: "Novo nome",
    slug: "cliente",
    cnpj: "12345678000199",
    primary_contact_email: "a@b.com",
  };

  it("edição parcial não inclui chaves autocadastro — não zeram no merge", () => {
    const { sensitive } = splitClientFormPayload(partialForm);
    expect(sensitive.cpf).toBeUndefined();
    expect(sensitive.focal_point_name).toBeUndefined();
    expect(sensitive.formal_email).toBeUndefined();
    expect(sensitive.financial_contact_name).toBeUndefined();
    expect(sensitive.legal_representative_cpf).toBeUndefined();
    expect(sensitive.cnpj).toBe("12345678000199");
  });

  it("form completo admin grava contatos estendidos", () => {
    const full: ClientOutput = {
      ...partialForm,
      cpf: "12345678901",
      formal_email: "formal@dryos.io",
      focal_point_name: "Maria Focal",
      focal_point_email: "focal@dryos.io",
      focal_point_phone: "11999999999",
      financial_contact_name: "Fin",
      financial_contact_email: "fin@dryos.io",
      legal_representative_cpf: "10987654321",
      legal_representative_email: "rep@dryos.io",
    };
    const patch = clientSensitivePatchFromOutput(full);
    expect(patch.focal_point_name).toBe("Maria Focal");
    expect(patch.legal_representative_email).toBe("rep@dryos.io");
  });

  it("clientDetailToClientOutput expõe campos para merge MCP", () => {
    const detail = mergeClientRows(base, sensitiveRow);
    const out = clientDetailToClientOutput(detail);
    expect(out.focal_point_name).toBe("Maria Focal");
    expect(out.formal_email).toBe("formal@dryos.io");
  });
});