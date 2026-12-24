import { describe, expect, it } from "vitest";
import { personSchema } from "@/lib/validators/person";

describe("personSchema whatsapp", () => {
  it("accepts BR whatsapp and normalizes to E.164", () => {
    const parsed = personSchema.safeParse({
      kind: "internal",
      name: "Ana",
      specialty: "Ops",
      whatsapp: "(21) 99633-6402",
      hourly_rate: null,
      monthly_compensation: null,
      contracted_weekly_hours: null,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.whatsapp).toBe("+5521996336402");
    }
  });

  it("rejects invalid whatsapp", () => {
    const parsed = personSchema.safeParse({
      kind: "internal",
      name: "Ana",
      specialty: "Ops",
      whatsapp: "abc",
      hourly_rate: null,
      monthly_compensation: null,
      contracted_weekly_hours: null,
    });
    expect(parsed.success).toBe(false);
  });
});