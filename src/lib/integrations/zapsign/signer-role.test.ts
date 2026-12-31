import { describe, expect, it } from "vitest";
import { matchSignerRole } from "@/lib/integrations/zapsign/signer-role";

const resolved = {
  clientName: "Rep Demo",
  clientEmail: "rep@example.test",
  dryosName: "Interno Demo",
  dryosEmail: "dryos@example.test",
};

describe("matchSignerRole", () => {
  it("prioriza e-mail", () => {
    expect(matchSignerRole({ email: "dryos@example.test", name: "Outro" }, resolved)).toBe("dryos");
    expect(matchSignerRole({ email: "rep@example.test" }, resolved)).toBe("client");
  });

  it("cai no nome quando e-mail difere", () => {
    expect(matchSignerRole({ name: "Interno Demo" }, resolved)).toBe("dryos");
  });
});