import { describe, expect, it } from "vitest";
import { meetingIdToGoogleEventId } from "@/lib/google-calendar/google-event-id";

describe("meetingIdToGoogleEventId", () => {
  it("deriva id determinístico em base32hex válido", () => {
    const meetingId = "881c0252-a269-4296-8af3-d235b3c78efc";
    const googleId = meetingIdToGoogleEventId(meetingId);
    expect(googleId).toBe("881c0252a26942968af3d235b3c78efc");
    expect(googleId).toMatch(/^[a-v0-9]{32}$/);
    expect(meetingIdToGoogleEventId(meetingId)).toBe(googleId);
  });
});