import { beforeEach, describe, expect, it, vi } from "vitest";

// Depois de 20261202150100 (#237), e-mail de pessoa externa fica em person_external_contacts
// e persons.email é null para kind=external. O convite precisa continuar chegando ao cliente.

vi.mock("@/lib/google-calendar/config", () => ({
  googleOAuthConfigured: () => true,
}));

const upsertMeetingEvent = vi.fn().mockResolvedValue({
  id: "evt1",
  htmlLink: "https://calendar.google.com/event?eid=evt1",
  meetLink: "https://meet.google.com/abc-defg-hij",
});

vi.mock("@/lib/db/client", () => ({
  createAdmin: () => ({
    from: (table: string) => {
      if (table === "meetings") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () =>
                Promise.resolve({
                  data: {
                    id: "m1",
                    title: "Kickoff",
                    scheduled_at: "2026-12-03T15:00:00.000Z",
                    ended_at: null,
                    operation_id: "op1",
                    google_event_id: null,
                    google_meet_link: null,
                    google_calendar_send_invites: true,
                    google_calendar_creator_user_id: null,
                  },
                  error: null,
                }),
            }),
          }),
          update: () => ({ eq: () => Promise.resolve({ error: null }) }),
        };
      }
      if (table === "persons") {
        return {
          select: () => ({
            in: () => ({
              is: () =>
                Promise.resolve({
                  data: [
                    { id: "p-int", email: "rafael@dryos.studio" },
                    { id: "p-ext", email: null },
                  ],
                  error: null,
                }),
            }),
          }),
        };
      }
      if (table === "person_external_contacts") {
        return {
          select: () => ({
            in: () =>
              Promise.resolve({
                data: [{ person_id: "p-ext", email: "Cliente@Exemplo.com.br" }],
                error: null,
              }),
          }),
        };
      }
      return {};
    },
  }),
}));

vi.mock("@/lib/google-calendar/token-access", () => ({
  getValidGoogleCalendarAccessTokenForUserId: () =>
    Promise.resolve({ accessToken: "at", calendarId: "primary" }),
}));

vi.mock("@/lib/google-calendar/api-client", () => ({
  GoogleCalendarApiClient: class {
    upsertMeetingEvent = upsertMeetingEvent;
  },
}));

vi.mock("@/lib/utils/log-route-error", () => ({ logRouteError: vi.fn() }));

describe("convite do Google Calendar inclui participante externo", () => {
  beforeEach(() => upsertMeetingEvent.mockClear());

  it("busca o e-mail do cliente em person_external_contacts", async () => {
    const { syncMeetingWithGoogleCalendar } = await import(
      "@/lib/google-calendar/sync-meeting"
    );
    await syncMeetingWithGoogleCalendar({
      meetingId: "m1",
      actorUserId: "user-1",
      authz: {
        kind: "user",
        actorUserId: "user-1",
        enforceCreator: true,
      },
      mode: "create",
      sendInvites: true,
      attendeeIds: ["p-int", "p-ext"],
    });
    expect(upsertMeetingEvent).toHaveBeenCalledTimes(1);
    expect(upsertMeetingEvent.mock.calls[0]?.[1].attendeeEmails).toEqual([
      "rafael@dryos.studio",
      "cliente@exemplo.com.br",
    ]);
  });
});

describe("mergeAttendeeEmails", () => {
  it("usa persons.email, cai para o contato externo e remove duplicados/inválidos", async () => {
    const { mergeAttendeeEmails } = await import("@/lib/google-calendar/sync-meeting");
    expect(
      mergeAttendeeEmails(
        [
          { id: "a", email: "a@dryos.studio" },
          { id: "b", email: null },
          { id: "c", email: " " },
          { id: "d", email: "A@dryos.studio" },
          { id: "e", email: null },
        ],
        [
          { person_id: "b", email: "b@cliente.com" },
          { person_id: "c", email: "sem-arroba" },
        ],
      ),
    ).toEqual(["a@dryos.studio", "b@cliente.com"]);
  });
});