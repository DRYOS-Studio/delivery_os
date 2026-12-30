import { createAdmin } from "@/lib/db/client";

export async function logGoogleCalendarOrphanEvent(input: {
  meetingId: string;
  operationId: string;
  googleEventId: string;
  creatorUserId: string | null;
  reason: string;
}): Promise<void> {
  const admin = createAdmin();
  const { error } = await admin.from("google_calendar_orphan_events").insert({
    meeting_id: input.meetingId,
    operation_id: input.operationId,
    google_event_id: input.googleEventId,
    creator_user_id: input.creatorUserId,
    reason: input.reason.slice(0, 500),
  });
  if (error) {
    throw new Error(`logGoogleCalendarOrphanEvent: ${error.message}`);
  }
}

export async function markGoogleCalendarReconnectRequired(
  userId: string,
): Promise<void> {
  const admin = createAdmin();
  const { error } = await admin
    .from("google_calendar_connections")
    .update({ reconnect_required_at: new Date().toISOString() })
    .eq("user_id", userId);
  if (error) {
    throw new Error(`markGoogleCalendarReconnectRequired: ${error.message}`);
  }
}