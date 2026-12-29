import { describe, expect, it } from "vitest";
import { registrationInvitationStatusLabel } from "@/lib/client-intake/registration-invitation-status";

describe("registrationInvitationStatusLabel", () => {
  it("traduz preenchido e expirado", () => {
    expect(registrationInvitationStatusLabel("preenchido")).toBe(
      "Aguardando aprovação",
    );
    expect(registrationInvitationStatusLabel("expirado")).toBe("Expirado");
    expect(registrationInvitationStatusLabel("aprovado")).toBe("Aprovado");
  });
});