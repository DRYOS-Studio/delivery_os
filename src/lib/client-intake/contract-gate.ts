import type { Database } from "@/lib/db/types";
import { calendarDaysBetween } from "@/lib/tasks/due-badge";

export type ClientContractStatus =
  Database["public"]["Enums"]["client_contract_status"];

export const OPERATION_CONTRACT_GATE_MESSAGE =
  "Operação bloqueada: marque o contrato como assinado ou peça a liberação a um admin.";

export function isOperationContractGateError(message: string): boolean {
  return message.includes(OPERATION_CONTRACT_GATE_MESSAGE);
}

export type ContractSummary = {
  id: string;
  status: ClientContractStatus;
  statusChangedAt: string | null;
  startDate: string | null;
  signatureStatus: string | null;
};

export type ContractGateSnapshot = {
  inGate: boolean;
  overrideAt: string | null;
  hasAnyOperation: boolean;
  contracts: ContractSummary[];
};

export type IntakeContractPipelineStage =
  | "contrato_pendente"
  | "aguardando_assinatura"
  | null;

export function clientCanCreateOperationFromGate(
  snap: ContractGateSnapshot,
): boolean {
  if (!snap.inGate) return true;
  if (snap.overrideAt) return true;
  if (snap.hasAnyOperation) return true;
  if (snap.contracts.some((c) => c.status === "vigente")) return true;
  return false;
}

export function intakeContractPipelineStage(
  snap: ContractGateSnapshot,
  hasActiveOperation: boolean,
): IntakeContractPipelineStage {
  if (!snap.inGate || hasActiveOperation || snap.overrideAt) return null;
  if (snap.contracts.some((c) => c.status === "aguardando_assinatura")) {
    return "aguardando_assinatura";
  }
  const blocking = snap.contracts.every(
    (c) =>
      c.status === "rascunho" ||
      c.status === "em_teste" ||
      c.status === "encerrada",
  );
  if (snap.contracts.length === 0 || blocking) {
    return "contrato_pendente";
  }
  return "contrato_pendente";
}

export type ContractGateAlertInput = {
  clientId: string;
  clientLabel: string;
  stage: IntakeContractPipelineStage;
  contracts: ContractSummary[];
  approvedSetupAnchorIso: string;
  overrideAtIso: string | null;
  signedAtIso: string | null;
  todayYmd: string;
  alertDaysApprovedSetup: number;
  alertDaysAwaitingSignature: number;
};

export type ContractGateAlert = {
  id: string;
  message: string;
  primaryLabel: string;
  primaryHref: string;
};

function daysSinceInstant(iso: string, todayYmd: string): number {
  const day = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return 0;
  return Math.max(0, calendarDaysBetween(day, todayYmd));
}

export function buildContractGateAlerts(
  input: ContractGateAlertInput,
): ContractGateAlert[] {
  const alerts: ContractGateAlert[] = [];
  const href = `/clients/${input.clientId}/entrada`;

  if (input.stage === "contrato_pendente") {
    const waitDays = daysSinceInstant(input.approvedSetupAnchorIso, input.todayYmd);
    if (waitDays > input.alertDaysApprovedSetup) {
      alerts.push({
        id: `contract-pending-${input.clientId}`,
        message: `${input.clientLabel} aprovado sem contrato há mais de ${input.alertDaysApprovedSetup} dia(s).`,
        primaryLabel: "Registrar contrato",
        primaryHref: href,
      });
    }
  }

  if (input.stage === "aguardando_assinatura") {
    const waiting = input.contracts.filter(
      (c) => c.status === "aguardando_assinatura",
    );
    const anchor =
      waiting
        .map((c) => c.statusChangedAt)
        .filter((v): v is string => Boolean(v))
        .sort()[0] ?? input.approvedSetupAnchorIso;
    const waitDays = daysSinceInstant(anchor, input.todayYmd);
    if (waitDays > input.alertDaysAwaitingSignature) {
      alerts.push({
        id: `contract-signing-stuck-${input.clientId}`,
        message: `${input.clientLabel} aguardando assinatura há ${waitDays} dia(s).`,
        primaryLabel: "Ver contrato",
        primaryHref: href,
      });
    }
  }

  return alerts;
}

export function approvedSetupAlertAnchorIso(input: {
  overrideAtIso: string | null;
  signedAtIso: string | null;
  approvedAtIso: string;
}): string {
  if (input.overrideAtIso) return input.overrideAtIso;
  if (input.signedAtIso) return input.signedAtIso;
  return input.approvedAtIso;
}

export function clientJourneyContractGateCta(
  clientId: string,
  snap: ContractGateSnapshot,
): { href: string; label: string } | null {
  if (!snap.inGate || snap.overrideAt) return null;
  if (clientCanCreateOperationFromGate(snap)) return null;
  const stage = intakeContractPipelineStage(snap, false);
  const href = `/clients/${clientId}/entrada`;
  if (stage === "aguardando_assinatura") {
    return { href, label: "Contrato aguardando assinatura" };
  }
  return { href, label: "Falta registrar o contrato" };
}

export function clientContractStatusLabel(status: ClientContractStatus): string {
  switch (status) {
    case "rascunho":
      return "Rascunho";
    case "aguardando_assinatura":
      return "Aguardando assinatura";
    case "em_teste":
      return "Em teste";
    case "vigente":
      return "Vigente";
    case "encerrada":
      return "Encerrada";
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}