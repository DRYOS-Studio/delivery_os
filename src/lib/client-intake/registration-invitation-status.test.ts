import { describe, expect, it } from "vitest";
import { registrationInvitationStatusLabel } from "@/lib/client-intake/registration-invitation-status";

describe("registrationInvitationStatusLabel", () => {
  it("traduz preenchido", () => {
    expect(registrationInvitationStatusLabel("preenchido")).toBe(
      "Aguardando aprovação",
    );
  });
});