type MeetingCreatorRow = {
  google_calendar_creator_user_id: string | null;
};

export type GoogleCalendarSyncAuthz =
  | { kind: "system" }
  | { kind: "user"; actorUserId: string; enforceCreator: boolean };

export type GoogleCalendarTokenSubjectResult =
  | { ok: true; tokenUserId: string }
  | { ok: false; error: string; code: "forbidden" | "invalid_state" };

/**
 * Define qual user_id recebe o access token Google. Nunca confia em input do cliente:
 * usa só o criador persistido no meeting, ou o ator na primeira sync create.
 */
export function resolveGoogleCalendarTokenSubject(input: {
  meeting: MeetingCreatorRow;
  mode: "create" | "update" | "cancel";
  actorUserId: string;
  authz: GoogleCalendarSyncAuthz;
}): GoogleCalendarTokenSubjectResult {
  const stored = input.meeting.google_calendar_creator_user_id;

  if (input.authz.kind === "user" && input.authz.enforceCreator) {
    if (stored && stored !== input.authz.actorUserId) {
      return {
        ok: false,
        error: "Somente o criador da reunião pode sincronizar com o Google Calendar.",
        code: "forbidden",
      };
    }
  }

  if (stored) {
    return { ok: true, tokenUserId: stored };
  }

  if (input.mode !== "create") {
    return {
      ok: false,
      error: "Reunião sem criador Google Calendar registrado.",
      code: "invalid_state",
    };
  }

  return { ok: true, tokenUserId: input.actorUserId };
}