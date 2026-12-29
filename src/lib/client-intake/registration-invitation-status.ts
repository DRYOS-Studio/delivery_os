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