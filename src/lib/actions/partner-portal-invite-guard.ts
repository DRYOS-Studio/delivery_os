import type { Database } from "@/lib/db/types";

export type UserRole = Database["public"]["Enums"]["user_role"];

export const PARTNER_INVITE_INTERNAL_USER_MESSAGE =
  "Este e-mail já é usuário interno (admin/membro). Use outro e-mail para o parceiro.";

export const PARTNER_INVITE_ALREADY_LINKED_MESSAGE =
  "Este usuário de parceiro já está vinculado a outro indicador. Use outro e-mail.";

export type PartnerInviteGuardInput = {
  existingRole: UserRole | null;
  userLinkedPartnerId: string | null;
  targetPartnerId: string;
};

export type PartnerInviteGuardResult =
  | { ok: true; clearOperationMembers: boolean }
  | { ok: false; error: string; code: "state_conflict" };

export function evaluatePartnerPortalInvite(
  input: PartnerInviteGuardInput,
): PartnerInviteGuardResult {
  const { existingRole, userLinkedPartnerId, targetPartnerId } = input;

  if (existingRole === "admin" || existingRole === "member") {
    return {
      ok: false,
      error: PARTNER_INVITE_INTERNAL_USER_MESSAGE,
      code: "state_conflict",
    };
  }

  if (existingRole === "partner") {
    if (
      userLinkedPartnerId != null &&
      userLinkedPartnerId !== targetPartnerId
    ) {
      return {
        ok: false,
        error: PARTNER_INVITE_ALREADY_LINKED_MESSAGE,
        code: "state_conflict",
      };
    }
    return { ok: true, clearOperationMembers: true };
  }

  return { ok: true, clearOperationMembers: true };
}