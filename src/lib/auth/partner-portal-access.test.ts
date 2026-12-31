import { describe, expect, it } from "vitest";
import { isPartner } from "@/lib/auth/server";

describe("isolamento de papel partner", () => {
  it("membro e admin não são parceiro", () => {
    expect(isPartner("member")).toBe(false);
    expect(isPartner("admin")).toBe(false);
  });

  it("somente role partner", () => {
    expect(isPartner("partner")).toBe(true);
  });
});