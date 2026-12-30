import { getGoogleCalendarConnectionPublicForCurrentUser } from "@/lib/db/queries/google-calendar-integration";
import { GoogleCalendarApiClient } from "@/lib/google-calendar/api-client";
import { GOOGLE_CALENDAR_TIMEZONE } from "@/lib/google-calendar/config";
import { getValidGoogleCalendarAccessTokenForCurrentUser } from "@/lib/google-calendar/token-access";
import { logRouteError } from "@/lib/utils/log-route-error";

export type GoogleAgendaItem = {
  id: string;
  title: string;
  startIso: string;
  endIso: string;
  htmlLink: string | null;
  meetLink: string | null;
};

export type GoogleAgendaLoad =
  | { kind: "hidden" }
  | { kind: "disconnected" }
  | { kind: "ok"; accountEmail: string; calendarLabel: string | null; items: GoogleAgendaItem[] }
  | { kind: "error" };

function ymdBoundsUtc(ymd: string, daysAhead: number): {
  timeMinIso: string;
  timeMaxIso: string;
} {
  const start = new Date(`${ymd}T00:00:00`);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + daysAhead);
  return {
    timeMinIso: start.toISOString(),
    timeMaxIso: end.toISOString(),
  };
}

/** Agenda na Home: somente calendário do usuário logado. */
export async function loadGoogleCalendarAgenda(
  todayYmd: string,
  daysAhead = 7,
): Promise<GoogleAgendaLoad> {
  try {
    const connection = await getGoogleCalendarConnectionPublicForCurrentUser();
    if (!connection.connected) {
      return { kind: "disconnected" };
    }
    const auth = await getValidGoogleCalendarAccessTokenForCurrentUser();
    if (!auth) {
      return { kind: "disconnected" };
    }
    const { timeMinIso, timeMaxIso } = ymdBoundsUtc(todayYmd, daysAhead);
    const client = new GoogleCalendarApiClient(
      auth.accessToken,
      auth.calendarId,
    );
    const events = await client.listEvents({
      timeMinIso,
      timeMaxIso,
      maxResults: 25,
    });
    return {
      kind: "ok",
      accountEmail: connection.accountEmail ?? "",
      calendarLabel: connection.calendarSummary,
      items: events.map((e) => ({
        id: e.id,
        title: e.summary,
        startIso: e.startIso,
        endIso: e.endIso,
        htmlLink: e.htmlLink,
        meetLink: e.meetLink,
      })),
    };
  } catch (e) {
    logRouteError("loadGoogleCalendarAgenda", e, {
      timeZone: GOOGLE_CALENDAR_TIMEZONE,
    });
    return { kind: "error" };
  }
}