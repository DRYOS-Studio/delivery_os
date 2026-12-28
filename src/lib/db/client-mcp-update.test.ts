import { describe, expect, it } from "vitest";
import {
  clientDetailToClientOutput,
  mergeClientMcpUpdatePatch,
} from "@/lib/db/client-payload";
import type { ClientDetail } from "@/lib/db/client-payload";

const sample: ClientDetail = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Dra. Ana",
  slug: "dra-ana",
  notes: null,
  legal_name: null,
  medical_specialty: "Dermatologia",
  trade_name: null,
  person_type: "pf",
  profession: "Médica",
  marital_status: null,
  legal_representative_name: null,
  legal_representative_role: null,
  legal_representative_marital_status: null,
  journey_status: "ativo",
  onboarding_d0: null,
  intake_hold_reason: null,
  intake_held_at: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  archived_at: null,
  cnpj: null,
  cpf: null,
  inscricao_estadual: null,
  formal_email: null,
  primary_contact_name: "Ana",
  primary_contact_email: "ana@example.com",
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
};

describe("mergeClientMcpUpdatePatch", () => {
  it("preserves medical_specialty when patch omits the field", () => {
    const merged = mergeClientMcpUpdatePatch(sample, { name: "Dra. Ana Silva" });
    expect(merged.medical_specialty).toBe("Dermatologia");
    expect(merged.name).toBe("Dra. Ana Silva");
    expect(merged.primary_contact_email).toBe("ana@example.com");
  });

  it("round-trips medical_specialty from client detail", () => {
    const out = clientDetailToClientOutput(sample);
    expect(out.medical_specialty).toBe("Dermatologia");
  });
});