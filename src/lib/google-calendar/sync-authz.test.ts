import { describe, expect, it } from "vitest";
import { resolveGoogleCalendarTokenSubject } from "@/lib/google-calendar/sync-authz";

describe("resolveGoogleCalendarTokenSubject", () => {
  const storedCreator = "881c0252-a269-4296-8af3-d235b3c78efc";
  const otherUser = "11111111-1111-1111-1111-111111111111";

  it("usa sempre o criador persistido para token", () => {
    const r = resolveGoogleCalendarTokenSubject({
      meeting: { google_calendar_creator_user_id: storedCreator },
      mode: "update",
      actorUserId: otherUser,
      authz: { kind: "system" },
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.tokenUserId).toBe(storedCreator);
    }
  });

  it("bloqueia usuário que não é o criador quando enforceCreator", () => {
    const r = resolveGoogleCalendarTokenSubject({
      meeting: { google_calendar_creator_user_id: storedCreator },
      mode: "update",
      actorUserId: otherUser,
      authz: {
        kind: "user",
        actorUserId: otherUser,
        enforceCreator: true,
      },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.code).toBe("forbidden");
    }
  });

  it("primeira sync create usa ator quando criador ainda é null", () => {
    const r = resolveGoogleCalendarTokenSubject({
      meeting: { google_calendar_creator_user_id: null },
      mode: "create",
      actorUserId: otherUser,
      authz: {
        kind: "user",
        actorUserId: otherUser,
        enforceCreator: true,
      },
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.tokenUserId).toBe(otherUser);
    }
  });
});