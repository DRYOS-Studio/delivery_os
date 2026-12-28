import { INVITE_NEGOTIATION_PAUSE_PREFIX } from "@/lib/client-intake/constants";

export function formatInviteNegotiationPauseNote(reason: string): string {
  const text = reason.trim();
  return `${INVITE_NEGOTIATION_PAUSE_PREFIX}${text}`;
}

export function isInviteNegotiationPaused(inviteNote: string | null): boolean {
  if (!inviteNote) return false;
  return inviteNote.startsWith(INVITE_NEGOTIATION_PAUSE_PREFIX);
}

export function negotiationPauseReasonFromNote(inviteNote: string | null): string | null {
  if (!isInviteNegotiationPaused(inviteNote)) return null;
  return inviteNote!.slice(INVITE_NEGOTIATION_PAUSE_PREFIX.length).trim() || null;
}

/** Remove o prefixo de pausa mantendo eventual nota anterior abaixo do marcador. */
export function clearInviteNegotiationPause(inviteNote: string | null): string | null {
  if (!isInviteNegotiationPaused(inviteNote)) return inviteNote;
  const rest = inviteNote!.slice(INVITE_NEGOTIATION_PAUSE_PREFIX.length).trim();
  return rest.length > 0 ? rest : null;
}