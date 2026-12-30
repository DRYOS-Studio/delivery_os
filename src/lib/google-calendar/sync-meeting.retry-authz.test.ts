import { beforeEach, describe, expect, it, vi } from "vitest";

const getTokenForUser = vi.fn();

vi.mock("@/lib/google-calendar/config", () => ({
  googleOAuthConfigured: () => true,
}));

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
                    title: "R",
                    scheduled_at: "2026-11-26T15:00:00.000Z",
                    ended_at: null,
                    operation_id: "op1",
                    google_event_id: "evt",
                    google_meet_link: "https://meet.google.com/x",
                    google_calendar_send_invites: false,
                    google_calendar_creator_user_id:
                      "881c0252-a269-4296-8af3-d235b3c78efc",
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
              is: () => Promise.resolve({ data: [], error: null }),
            }),
          }),
        };
      }
      return {};
    },
  }),
}));

vi.mock("@/lib/google-calendar/token-access", () => ({
  getValidGoogleCalendarAccessTokenForUserId: (userId: string) =>
    getTokenForUser(userId),
}));

vi.mock("@/lib/google-calendar/api-client", () => ({
  GoogleCalendarApiClient: class {
    upsertMeetingEvent = vi.fn();
  },
}));

vi.mock("@/lib/utils/log-route-error", () => ({ logRouteError: vi.fn() }));

describe("syncMeetingWithGoogleCalendar retry por outro usuário", () => {
  beforeEach(() => {
    getTokenForUser.mockClear();
  });

  it("não carrega token do criador quando ator não é o criador", async () => {
    const { syncMeetingWithGoogleCalendar } = await import(
      "@/lib/google-calendar/sync-meeting"
    );
    const result = await syncMeetingWithGoogleCalendar({
      meetingId: "m1",
      actorUserId: "11111111-1111-1111-1111-111111111111",
      authz: {
        kind: "user",
        actorUserId: "11111111-1111-1111-1111-111111111111",
        enforceCreator: true,
      },
      mode: "update",
      sendInvites: false,
      attendeeIds: [],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe("forbidden");
    }
    expect(getTokenForUser).not.toHaveBeenCalled();
  });
});