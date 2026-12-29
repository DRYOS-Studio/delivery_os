import type { Database } from "@/lib/db/types";

type InvitationStatus =
  Database["public"]["Enums"]["client_registration_invitation_status"];

export function registrationInvitationStatusLabel(
  status: InvitationStatus | string,
): string {
  switch (status) {
    case "enviado":
      return "Convite enviado";
    case "preenchido":
      return "Aguardando aprovação";
    case "aprovado":
      return "Aprovado";
    case "cancelado":
      return "Cancelado";
    case "expirado":
      return "Expirado";
    default:
      return status;
  }
}

/** Rótulo na fila: expirado colapsado ou status conhecido; senão etapa do pipeline. */
export function pipelineInviteStatusLabel(
  effectiveStatus: string,
  stageLabel: string,
  collapsed: boolean,
): string {
  if (collapsed && effectiveStatus === "expirado") {
    return registrationInvitationStatusLabel("expirado");
  }
  const labeled = registrationInvitationStatusLabel(effectiveStatus);
  return labeled !== effectiveStatus ? labeled : stageLabel;
}