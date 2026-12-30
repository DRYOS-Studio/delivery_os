import { describe, expect, it } from "vitest";
import {
  approvedSetupAlertAnchorIso,
  buildContractGateAlerts,
  clientCanCreateOperationFromGate,
  clientJourneyContractGateCta,
  intakeContractPipelineStage,
} from "@/lib/client-intake/contract-gate";

const baseSnap = {
  inGate: true,
  overrideAt: null,
  hasAnyOperation: false,
  contracts: [] as {
    id: string;
    status: "rascunho";
    statusChangedAt: null;
    startDate: null;
    signatureStatus: null;
  }[],
};

describe("contract-gate", () => {
  it("bloqueia operação sem vigente nem liberação", () => {
    expect(
      clientCanCreateOperationFromGate({
        ...baseSnap,
        contracts: [
          {
            id: "1",
            status: "rascunho",
            statusChangedAt: null,
            startDate: null,
            signatureStatus: null,
          },
        ],
      }),
    ).toBe(false);
  });

  it("libera com contrato vigente", () => {
    expect(
      clientCanCreateOperationFromGate({
        ...baseSnap,
        contracts: [
          {
            id: "1",
            status: "vigente",
            statusChangedAt: "2026-01-04T12:00:00Z",
            startDate: "2026-01-04",
            signatureStatus: null,
          },
        ],
      }),
    ).toBe(true);
  });

  it("etapa aguardando assinatura", () => {
    expect(
      intakeContractPipelineStage(
        {
          ...baseSnap,
          contracts: [
            {
              id: "1",
              status: "aguardando_assinatura",
              statusChangedAt: "2026-01-01T12:00:00Z",
              startDate: null,
              signatureStatus: "pending",
            },
          ],
        },
        false,
      ),
    ).toBe("aguardando_assinatura");
  });

  it("alerta de contrato pendente após 1 dia", () => {
    const alerts = buildContractGateAlerts({
      clientId: "c1",
      clientLabel: "Acme",
      stage: "contrato_pendente",
      contracts: [],
      approvedSetupAnchorIso: "2026-01-01T10:00:00Z",
      overrideAtIso: null,
      signedAtIso: null,
      todayYmd: "2026-01-03",
      alertDaysApprovedSetup: 1,
      alertDaysAwaitingSignature: 7,
    });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.message).toContain("sem contrato");
  });

  it("sem alerta de assinatura antes de 7 dias", () => {
    const alerts = buildContractGateAlerts({
      clientId: "c1",
      clientLabel: "Acme",
      stage: "aguardando_assinatura",
      contracts: [
        {
          id: "1",
          status: "aguardando_assinatura",
          statusChangedAt: "2026-01-01T12:00:00Z",
          startDate: null,
          signatureStatus: null,
        },
      ],
      approvedSetupAnchorIso: "2025-12-20T10:00:00Z",
      overrideAtIso: null,
      signedAtIso: null,
      todayYmd: "2026-01-03",
      alertDaysApprovedSetup: 1,
      alertDaysAwaitingSignature: 7,
    });
    expect(alerts).toHaveLength(0);
  });

  it("alerta de assinatura após 7 dias", () => {
    const alerts = buildContractGateAlerts({
      clientId: "c1",
      clientLabel: "Acme",
      stage: "aguardando_assinatura",
      contracts: [
        {
          id: "1",
          status: "aguardando_assinatura",
          statusChangedAt: "2026-01-01T12:00:00Z",
          startDate: null,
          signatureStatus: null,
        },
      ],
      approvedSetupAnchorIso: "2025-12-20T10:00:00Z",
      overrideAtIso: null,
      signedAtIso: null,
      todayYmd: "2026-01-09",
      alertDaysApprovedSetup: 1,
      alertDaysAwaitingSignature: 7,
    });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.message).toContain("assinatura");
  });

  it("CTA da jornada com trava de contrato", () => {
    expect(
      clientJourneyContractGateCta("cid", {
        ...baseSnap,
        contracts: [
          {
            id: "1",
            status: "aguardando_assinatura",
            statusChangedAt: null,
            startDate: null,
            signatureStatus: null,
          },
        ],
      }),
    ).toEqual({
      href: "/clients/cid/entrada",
      label: "Contrato aguardando assinatura",
    });
    expect(
      clientJourneyContractGateCta("cid", {
        ...baseSnap,
        overrideAt: "2026-01-01T00:00:00Z",
      }),
    ).toBeNull();
  });

  it("âncora de alerta aprovado usa liberação ou assinatura", () => {
    expect(
      approvedSetupAlertAnchorIso({
        approvedAtIso: "2026-01-01T00:00:00Z",
        overrideAtIso: null,
        signedAtIso: "2026-01-05T00:00:00Z",
      }),
    ).toBe("2026-01-05T00:00:00Z");
    expect(
      approvedSetupAlertAnchorIso({
        approvedAtIso: "2026-01-01T00:00:00Z",
        overrideAtIso: "2026-01-03T00:00:00Z",
        signedAtIso: "2026-01-05T00:00:00Z",
      }),
    ).toBe("2026-01-03T00:00:00Z");
  });
});