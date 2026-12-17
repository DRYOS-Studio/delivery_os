import { describe, expect, it } from "vitest";
import {
  validateCustomFieldMap,
  validateCustomFieldValue,
} from "@/lib/client-custom-fields/value";
import type { ClientCustomFieldDefinitionRow } from "@/lib/validators/client-custom-field";

const baseDef = (
  overrides: Partial<ClientCustomFieldDefinitionRow>,
): ClientCustomFieldDefinitionRow => ({
  id: "00000000-0000-4000-8000-000000000001",
  field_key: "specialty",
  label: "Especialidade",
  field_type: "select",
  options: ["Cardio", "Dermato"],
  sort_order: 0,
  is_required: false,
  visible_to_members: true,
  show_in_registration: false,
  archived_at: null,
  ...overrides,
});

describe("validateCustomFieldValue", () => {
  it("rejeita select fora das opções", () => {
    const r = validateCustomFieldValue(baseDef({}), "Outra");
    expect(r.ok).toBe(false);
  });

  it("aceita moeda numérica", () => {
    const r = validateCustomFieldValue(
      baseDef({ field_type: "currency", options: null }),
      "1234.5",
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toBe(1234.5);
  });
});

describe("validateCustomFieldMap", () => {
  it("rejeita chave desconhecida", () => {
    const defs = [baseDef({ field_key: "a", options: ["x"] })];
    const r = validateCustomFieldMap(defs, { unknown: "x" });
    expect(r.ok).toBe(false);
  });
});