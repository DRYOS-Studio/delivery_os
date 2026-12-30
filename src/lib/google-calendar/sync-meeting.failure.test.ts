import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/google-calendar/config", () => ({
  googleOAuthConfigured: () => true,
}));

const markUpdate = vi.fn().mockResolvedValue(undefined);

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
                    title: "Reunião",
                    scheduled_at: "2026-11-26T15:00:00.000Z",
                    ended_at: null,
                    operation_id: "op1",
                    google_event_id: null,
                    google_meet_link: null,
                    google_calendar_send_invites: false,
                    google_calendar_creator_user_id: null,
                  },
                  error: null,
                }),
            }),
          }),
          update: (patch: unknown) => {
            markUpdate(patch);
            return { eq: () => Promise.resolve({ error: null }) };
          },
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
  getValidGoogleCalendarAccessTokenForUserId: () =>
    Promise.resolve({ accessToken: "at", calendarId: "primary" }),
}));

vi.mock("@/lib/google-calendar/api-client", () => ({
  GoogleCalendarApiClient: class {
    upsertMeetingEvent = vi.fn().mockRejectedValue(new Error("Google indisponível"));
  },
}));

vi.mock("@/lib/utils/log-route-error", () => ({
  logRouteError: vi.fn(),
}));

describe("syncMeetingWithGoogleCalendar failure path", () => {
  beforeEach(() => {
    markUpdate.mockClear();
  });

  it("marca sync failed sem propagar erro", async () => {
    const { syncMeetingWithGoogleCalendar } = await import(
      "@/lib/google-calendar/sync-meeting"
    );
    const result = await syncMeetingWithGoogleCalendar({
      meetingId: "m1",
      actorUserId: "user-1",
      authz: {
        kind: "user",
        actorUserId: "user-1",
        enforceCreator: true,
      },
      mode: "create",
      sendInvites: false,
      attendeeIds: [],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe("failed");
    }

    expect(markUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        google_calendar_sync_status: "failed",
        google_calendar_sync_error: expect.stringContaining("Google"),
      }),
    );
  });
});