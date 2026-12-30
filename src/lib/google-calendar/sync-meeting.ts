import { createAdmin } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
import { GoogleCalendarApiClient } from "@/lib/google-calendar/api-client";
import {
  buildMeetingCalendarDescription,
  defaultMeetingEndIso,
} from "@/lib/google-calendar/build-event";
import { googleOAuthConfigured } from "@/lib/google-calendar/config";
import { meetingDeliveryUrl } from "@/lib/google-calendar/meeting-url";
import {
  type GoogleCalendarSyncAuthz,
  resolveGoogleCalendarTokenSubject,
} from "@/lib/google-calendar/sync-authz";
import { getValidGoogleCalendarAccessTokenForUserId } from "@/lib/google-calendar/token-access";
import { logRouteError } from "@/lib/utils/log-route-error";

export type MeetingGoogleSyncMode = "create" | "update" | "cancel";

export type GoogleCalendarSyncResult =
  | { ok: true; status: "synced" | "skipped" }
  | { ok: false; status: "failed"; error: string }
  | { ok: false; status: "forbidden"; error: string };

const SYNC_ERROR_MAX = 500;

function truncateError(message: string): string {
  return message.slice(0, SYNC_ERROR_MAX);
}

type MeetingSyncRow = {
  id: string;
  title: string;
  scheduled_at: string;
  ended_at: string | null;
  operation_id: string;
  google_event_id: string | null;
  google_meet_link: string | null;
  google_calendar_send_invites: boolean;
  google_calendar_creator_user_id: string | null;
};

async function loadMeetingForSync(
  meetingId: string,
): Promise<MeetingSyncRow | null> {
  const admin = createAdmin();
  const { data, error } = await admin
    .from("meetings")
    .select(
      "id, title, scheduled_at, ended_at, operation_id, google_event_id, google_meet_link, google_calendar_send_invites, google_calendar_creator_user_id",
    )
    .eq("id", meetingId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * E-mails dos participantes. Pessoa interna: persons.email. Pessoa externa (cliente):
 * person_external_contacts.email — desde 20261202150100 o e-mail externo não fica em persons.
 */
export function mergeAttendeeEmails(
  persons: { id: string; email: string | null }[],
  externalContacts: { person_id: string; email: string | null }[],
): string[] {
  const externalByPerson = new Map(
    externalContacts.map((c) => [c.person_id, c.email] as const),
  );
  const emails = persons
    .map((p) =>
      (p.email?.trim() || externalByPerson.get(p.id)?.trim() || "").toLowerCase(),
    )
    .filter((e) => e.includes("@"));
  return [...new Set(emails)];
}

async function loadAttendeeEmails(personIds: string[]): Promise<string[]> {
  if (personIds.length === 0) return [];
  const admin = createAdmin();
  const { data, error } = await admin
    .from("persons")
    .select("id, email")
    .in("id", personIds)
    .is("archived_at", null);
  if (error) throw new Error(error.message);
  const persons = data ?? [];
  if (persons.length === 0) return [];
  const { data: contacts, error: cErr } = await admin
    .from("person_external_contacts")
    .select("person_id, email")
    .in(
      "person_id",
      persons.map((p) => p.id),
    );
  if (cErr) throw new Error(cErr.message);
  return mergeAttendeeEmails(persons, contacts ?? []);
}

async function markMeetingGoogleSync(
  meetingId: string,
  patch: Database["public"]["Tables"]["meetings"]["Update"],
): Promise<void> {
  const admin = createAdmin();
  const { error } = await admin
    .from("meetings")
    .update(patch)
    .eq("id", meetingId);
  if (error) throw new Error(error.message);
}

export async function syncMeetingWithGoogleCalendar(input: {
  meetingId: string;
  actorUserId: string;
  authz: GoogleCalendarSyncAuthz;
  mode: MeetingGoogleSyncMode;
  sendInvites: boolean;
  attendeeIds: string[];
}): Promise<GoogleCalendarSyncResult> {
  const route = "syncMeetingWithGoogleCalendar";
  try {
    if (!googleOAuthConfigured()) {
      await markMeetingGoogleSync(input.meetingId, {
        google_calendar_sync_status: "skipped",
        google_calendar_send_invites: input.sendInvites,
      });
      return { ok: true, status: "skipped" };
    }

    const meeting = await loadMeetingForSync(input.meetingId);
    if (!meeting) {
      return { ok: true, status: "skipped" };
    }

    const subject = resolveGoogleCalendarTokenSubject({
      meeting,
      mode: input.mode,
      actorUserId: input.actorUserId,
      authz: input.authz,
    });
    if (!subject.ok) {
      if (subject.code === "forbidden") {
        return { ok: false, status: "forbidden", error: subject.error };
      }
      await markMeetingGoogleSync(input.meetingId, {
        google_calendar_sync_status: "skipped",
      });
      return { ok: true, status: "skipped" };
    }

    const auth = await getValidGoogleCalendarAccessTokenForUserId(
      subject.tokenUserId,
    );

    if (!auth) {
      await markMeetingGoogleSync(input.meetingId, {
        google_calendar_sync_status: "skipped",
        google_calendar_send_invites: input.sendInvites,
      });
      return { ok: true, status: "skipped" };
    }

    const client = new GoogleCalendarApiClient(
      auth.accessToken,
      auth.calendarId,
    );

    if (input.mode === "cancel") {
      if (!meeting.google_event_id) {
        await markMeetingGoogleSync(input.meetingId, {
          google_calendar_sync_status: "synced",
          google_calendar_sync_error: null,
        });
        return { ok: true, status: "synced" };
      }
      await client.cancelEvent(meeting.google_event_id, input.sendInvites);
      await markMeetingGoogleSync(input.meetingId, {
        google_event_id: null,
        google_event_html_link: null,
        google_meet_link: null,
        google_calendar_sync_status: "synced",
        google_calendar_sync_error: null,
        google_calendar_send_invites: input.sendInvites,
      });
      return { ok: true, status: "synced" };
    }

    const [attendeeEmails] = await Promise.all([
      loadAttendeeEmails(input.attendeeIds),
    ]);

    const deliveryUrl = meetingDeliveryUrl(meeting.operation_id, meeting.id);
    const description = buildMeetingCalendarDescription({
      deliveryMeetingUrl: deliveryUrl,
      meetLink: meeting.google_meet_link,
    });

    const eventInput = {
      summary: meeting.title,
      description,
      startIso: meeting.scheduled_at,
      endIso: defaultMeetingEndIso(meeting.scheduled_at, meeting.ended_at),
      attendeeEmails,
      sendInvites: input.sendInvites,
    };

    const result = await client.upsertMeetingEvent(meeting.id, eventInput, {
      existingGoogleEventId: meeting.google_event_id,
      existingMeetLink: meeting.google_meet_link,
    });

    const creatorToPersist =
      meeting.google_calendar_creator_user_id ?? subject.tokenUserId;

    await markMeetingGoogleSync(input.meetingId, {
      google_event_id: result.id,
      google_event_html_link: result.htmlLink,
      google_meet_link: result.meetLink,
      google_calendar_sync_status: "synced",
      google_calendar_sync_error: null,
      google_calendar_send_invites: input.sendInvites,
      google_calendar_creator_user_id: creatorToPersist,
    });
    return { ok: true, status: "synced" };
  } catch (e) {
    const message = truncateError(
      e instanceof Error ? e.message : "Erro desconhecido.",
    );
    logRouteError(route, e, {
      meetingId: input.meetingId,
      mode: input.mode,
    });
    await markMeetingGoogleSync(input.meetingId, {
      google_calendar_sync_status: "failed",
      google_calendar_sync_error: message,
      google_calendar_send_invites: input.sendInvites,
    });
    return { ok: false, status: "failed", error: message };
  }
}

export async function triggerMeetingGoogleCalendarSync(input: {
  actorUserId: string;
  authz: GoogleCalendarSyncAuthz;
  meetingId: string;
  mode: MeetingGoogleSyncMode;
  sendInvites?: boolean;
  attendeeIds: string[];
}): Promise<GoogleCalendarSyncResult> {
  return syncMeetingWithGoogleCalendar({
    actorUserId: input.actorUserId,
    authz: input.authz,
    meetingId: input.meetingId,
    mode: input.mode,
    sendInvites: input.sendInvites ?? false,
    attendeeIds: input.attendeeIds,
  });
}