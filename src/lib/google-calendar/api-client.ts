import { randomUUID } from "node:crypto";
import {
  GOOGLE_API_TIMEOUT_MS,
  GOOGLE_CALENDAR_API_BASE,
  GOOGLE_CALENDAR_TIMEZONE,
} from "@/lib/google-calendar/config";
import { meetingIdToGoogleEventId } from "@/lib/google-calendar/google-event-id";

export type GoogleCalendarEventInput = {
  summary: string;
  description: string;
  startIso: string;
  endIso: string;
  attendeeEmails: string[];
  sendInvites: boolean;
};

export type GoogleCalendarEventResult = {
  id: string;
  htmlLink: string | null;
  meetLink: string | null;
};

type ConferenceEntryPoint = { entryPointType?: string; uri?: string };

type GoogleEventResponse = {
  id?: string;
  summary?: string;
  htmlLink?: string;
  hangoutLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  conferenceData?: {
    entryPoints?: ConferenceEntryPoint[];
  };
};

function meetLinkFromEvent(data: GoogleEventResponse): string | null {
  if (data.hangoutLink?.trim()) return data.hangoutLink.trim();
  const video = data.conferenceData?.entryPoints?.find(
    (e) => e.entryPointType === "video" && e.uri,
  );
  return video?.uri?.trim() ?? null;
}

function sendUpdatesParam(sendInvites: boolean): string {
  return sendInvites ? "all" : "none";
}

function apiError(prefix: string, res: Response, text: string): Error {
  return new Error(`${prefix}: ${res.status} ${text.slice(0, 300)}`);
}

export class GoogleCalendarApiClient {
  constructor(
    private readonly accessToken: string,
    private readonly calendarId: string,
  ) {}

  private async request(
    path: string,
    init?: RequestInit & { searchParams?: Record<string, string> },
  ): Promise<Response> {
    const url = new URL(`${GOOGLE_CALENDAR_API_BASE}${path}`);
    if (init?.searchParams) {
      for (const [k, v] of Object.entries(init.searchParams)) {
        url.searchParams.set(k, v);
      }
    }
    const res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(GOOGLE_API_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
    return res;
  }

  async createEvent(
    input: GoogleCalendarEventInput,
    opts?: { googleEventId?: string; addMeet?: boolean },
  ): Promise<GoogleCalendarEventResult> {
    const addMeet = opts?.addMeet ?? true;
    const body = this.buildEventBody(input, { addMeet });
    if (opts?.googleEventId) {
      body.id = opts.googleEventId;
    }
    const searchParams: Record<string, string> = {
      sendUpdates: sendUpdatesParam(input.sendInvites),
    };
    if (addMeet) {
      searchParams.conferenceDataVersion = "1";
    }
    const res = await this.request(
      `/calendars/${encodeURIComponent(this.calendarId)}/events`,
      {
        method: "POST",
        searchParams,
        body: JSON.stringify(body),
      },
    );
    if (!res.ok) {
      const text = await res.text();
      throw apiError("Google create event", res, text);
    }
    const data = (await res.json()) as GoogleEventResponse;
    if (!data.id) throw new Error("Google create event sem id.");
    return {
      id: data.id,
      htmlLink: data.htmlLink ?? null,
      meetLink: meetLinkFromEvent(data),
    };
  }

  async updateEvent(
    eventId: string,
    input: GoogleCalendarEventInput,
    opts?: { addMeet?: boolean },
  ): Promise<GoogleCalendarEventResult> {
    const addMeet = opts?.addMeet ?? false;
    const body = this.buildEventBody(input, { addMeet });
    const searchParams: Record<string, string> = {
      sendUpdates: sendUpdatesParam(input.sendInvites),
    };
    if (addMeet) {
      searchParams.conferenceDataVersion = "1";
    }
    const res = await this.request(
      `/calendars/${encodeURIComponent(this.calendarId)}/events/${encodeURIComponent(eventId)}`,
      {
        method: "PATCH",
        searchParams,
        body: JSON.stringify(body),
      },
    );
    if (!res.ok) {
      const text = await res.text();
      throw apiError("Google update event", res, text);
    }
    const data = (await res.json()) as GoogleEventResponse;
    if (!data.id) throw new Error("Google update event sem id.");
    return {
      id: data.id,
      htmlLink: data.htmlLink ?? null,
      meetLink: meetLinkFromEvent(data),
    };
  }

  /**
   * Insert idempotente: ID determinístico derivado do meetingId evita duplicatas em retry/concorrência.
   */
  async upsertMeetingEvent(
    meetingId: string,
    input: GoogleCalendarEventInput,
    opts: {
      existingGoogleEventId: string | null;
      existingMeetLink: string | null;
    },
  ): Promise<GoogleCalendarEventResult> {
    const deterministicId = meetingIdToGoogleEventId(meetingId);
    const eventId = opts.existingGoogleEventId ?? deterministicId;
    const needsMeet = !opts.existingMeetLink?.trim();

    if (opts.existingGoogleEventId) {
      return this.updateEvent(eventId, input, { addMeet: needsMeet });
    }

    try {
      return await this.createEvent(input, {
        googleEventId: deterministicId,
        addMeet: true,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      if (message.includes("409")) {
        return this.updateEvent(deterministicId, input, { addMeet: needsMeet });
      }
      throw e;
    }
  }

  async cancelEvent(eventId: string, sendInvites: boolean): Promise<void> {
    const res = await this.request(
      `/calendars/${encodeURIComponent(this.calendarId)}/events/${encodeURIComponent(eventId)}`,
      {
        method: "DELETE",
        searchParams: { sendUpdates: sendUpdatesParam(sendInvites) },
      },
    );
    if (res.status === 404 || res.status === 410) return;
    if (!res.ok) {
      const text = await res.text();
      throw apiError("Google cancel event", res, text);
    }
  }

  async listEvents(input: {
    timeMinIso: string;
    timeMaxIso: string;
    maxResults?: number;
  }): Promise<
    {
      id: string;
      summary: string;
      startIso: string;
      endIso: string;
      htmlLink: string | null;
      meetLink: string | null;
    }[]
  > {
    const res = await this.request(
      `/calendars/${encodeURIComponent(this.calendarId)}/events`,
      {
        method: "GET",
        searchParams: {
          timeMin: input.timeMinIso,
          timeMax: input.timeMaxIso,
          singleEvents: "true",
          orderBy: "startTime",
          maxResults: String(input.maxResults ?? 20),
        },
      },
    );
    if (!res.ok) {
      const text = await res.text();
      throw apiError("Google list events", res, text);
    }
    const data = (await res.json()) as {
      items?: GoogleEventResponse[];
    };
    return (data.items ?? [])
      .filter((e) => e.id && (e.summary ?? e.start))
      .map((e) => {
        const startIso =
          e.start?.dateTime ??
          (e.start?.date ? `${e.start.date}T00:00:00Z` : "");
        const endIso =
          e.end?.dateTime ??
          (e.end?.date ? `${e.end.date}T00:00:00Z` : startIso);
        return {
          id: e.id!,
          summary: (e.summary ?? "(Sem título)").slice(0, 300),
          startIso,
          endIso,
          htmlLink: e.htmlLink ?? null,
          meetLink: meetLinkFromEvent(e),
        };
      })
      .filter((e) => e.startIso.length > 0);
  }

  async listCalendars(): Promise<
    { id: string; summary: string; primary?: boolean }[]
  > {
    const res = await this.request("/users/me/calendarList", { method: "GET" });
    if (!res.ok) {
      const text = await res.text();
      throw apiError("Google list calendars", res, text);
    }
    const data = (await res.json()) as {
      items?: { id?: string; summary?: string; primary?: boolean }[];
    };
    return (data.items ?? [])
      .filter((c): c is { id: string; summary: string; primary?: boolean } =>
        Boolean(c.id && c.summary),
      )
      .map((c) => ({
        id: c.id,
        summary: c.summary,
        ...(c.primary !== undefined ? { primary: c.primary } : {}),
      }));
  }

  private buildEventBody(
    input: GoogleCalendarEventInput,
    opts: { addMeet: boolean },
  ): Record<string, unknown> {
    const attendees = input.attendeeEmails
      .filter((e) => e.includes("@"))
      .map((email) => ({ email }));
    const body: Record<string, unknown> = {
      summary: input.summary,
      description: input.description,
      start: {
        dateTime: input.startIso,
        timeZone: GOOGLE_CALENDAR_TIMEZONE,
      },
      end: {
        dateTime: input.endIso,
        timeZone: GOOGLE_CALENDAR_TIMEZONE,
      },
      attendees,
    };
    if (opts.addMeet) {
      body.conferenceData = {
        createRequest: {
          requestId: randomUUID(),
          conferenceSolutionKey: { type: "hangoutsMeet" },
        },
      };
    }
    return body;
  }
}