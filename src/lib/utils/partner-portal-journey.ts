import type { ClientJourneyStatus } from "@/lib/utils/client-journey-status";
import { isClientJourneyStatus } from "@/lib/utils/client-journey-status";

export type PartnerPortalJourneyGroup =
  | "ativo"
  | "em_inicio"
  | "pausado"
  | "encerrado"
  | "desconhecido";

const GROUP_ORDER: Record<PartnerPortalJourneyGroup, number> = {
  ativo: 0,
  em_inicio: 1,
  pausado: 2,
  encerrado: 3,
  desconhecido: 4,
};

const EM_INICIO: ReadonlySet<ClientJourneyStatus> = new Set([
  "em_cadastro",
  "onboarding_pendente",
  "onboarding_agendado",
  "em_implantacao",
]);

export function partnerPortalJourneyGroup(
  status: ClientJourneyStatus | string,
): PartnerPortalJourneyGroup {
  if (!isClientJourneyStatus(status)) return "desconhecido";
  if (status === "ativo") return "ativo";
  if (EM_INICIO.has(status)) return "em_inicio";
  if (status === "pausado") return "pausado";
  if (status === "encerrado") return "encerrado";
  return "desconhecido";
}

export function partnerPortalJourneyLabel(
  status: ClientJourneyStatus | string,
): string {
  switch (partnerPortalJourneyGroup(status)) {
    case "ativo":
      return "Ativo";
    case "em_inicio":
      return "Em início";
    case "pausado":
      return "Pausado";
    case "encerrado":
      return "Encerrado";
    default:
      return "Situação não informada";
  }
}

export function comparePartnerPortalReferrals<
  T extends { clientName: string; journeyStatus: ClientJourneyStatus | string },
>(a: T, b: T): number {
  const ga = GROUP_ORDER[partnerPortalJourneyGroup(a.journeyStatus)];
  const gb = GROUP_ORDER[partnerPortalJourneyGroup(b.journeyStatus)];
  if (ga !== gb) return ga - gb;
  return a.clientName.localeCompare(b.clientName, "pt-BR");
}