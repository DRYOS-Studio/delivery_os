import { describe, expect, it } from "vitest";
import { patchCompanyPayableMcpSchema } from "@/lib/validators/company-payable";

describe("patchCompanyPayableMcpSchema", () => {
  it("rejeita patch vazio", () => {
    const r = patchCompanyPayableMcpSchema.safeParse({
      payable_id: "11111111-1111-4111-8111-111111111111",
    });
    expect(r.success).toBe(false);
  });

  it("aceita patch parcial", () => {
    const r = patchCompanyPayableMcpSchema.safeParse({
      payable_id: "11111111-1111-4111-8111-111111111111",
      due_date: "2026-12-01",
    });
    expect(r.success).toBe(true);
  });
});