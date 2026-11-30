import { describe, expect, it } from "vitest";
import { companyPayableScopeError } from "@/lib/db/company-payable-scope";

describe("companyPayableScopeError", () => {
  it("exige client_id com operation_id", () => {
    expect(
      companyPayableScopeError(null, "11111111-1111-4111-8111-111111111111"),
    ).toMatch(/client_id/);
  });

  it("aceita ambos nulos ou só client_id", () => {
    expect(companyPayableScopeError(null, null)).toBeNull();
    expect(
      companyPayableScopeError("11111111-1111-4111-8111-111111111111", null),
    ).toBeNull();
  });
});