import { describe, expect, it } from "vitest";
import {
  pipelineInviteStatusLabel,
  registrationInvitationStatusLabel,
} from "@/lib/client-intake/registration-invitation-status";

describe("registrationInvitationStatusLabel", () => {
  it("traduz preenchido e expirado", () => {
    expect(registrationInvitationStatusLabel("preenchido")).toBe(
      "Aguardando aprovação",
    );
    expect(registrationInvitationStatusLabel("expirado")).toBe("Expirado");
    expect(registrationInvitationStatusLabel("aprovado")).toBe("Aprovado");
  });

  it("pipelineInviteStatusLabel usa etapa quando status não tem rótulo", () => {
    expect(
      pipelineInviteStatusLabel("enviado", "Convite enviado", false),
    ).toBe("Convite enviado");
  });
});