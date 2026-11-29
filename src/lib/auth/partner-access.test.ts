import { describe, expect, it } from "vitest";
import { isPartner } from "@/lib/auth/server";
import { safeRedirectPath } from "@/lib/utils/safe-redirect";

describe("acesso parceiro", () => {
  it("isPartner identifica papel partner", () => {
    expect(isPartner("partner")).toBe(true);
    expect(isPartner("admin")).toBe(false);
    expect(isPartner("member")).toBe(false);
  });

  it("redirect seguro mantém /parceiro para login", () => {
    expect(safeRedirectPath("/parceiro")).toBe("/parceiro");
    expect(safeRedirectPath("/operations")).toBe("/operations");
  });
});