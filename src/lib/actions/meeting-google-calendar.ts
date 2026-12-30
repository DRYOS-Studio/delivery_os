"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, err, ok } from "@/lib/actions/_types";
import { requireUserAction } from "@/lib/auth/server";
import { getMeeting } from "@/lib/db/queries/meetings";
import { syncMeetingWithGoogleCalendar } from "@/lib/google-calendar/sync-meeting";

export async function retryMeetingGoogleCalendarSyncAction(
  meetingId: string,
  options?: { sendInvites?: boolean },
): Promise<ActionResult<{ operationId: string }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;

  const meeting = await getMeeting(meetingId);
  if (!meeting) return err("Reunião não encontrada.", "not_found");

  if (
    meeting.google_calendar_creator_user_id &&
    meeting.google_calendar_creator_user_id !== userResult.data.id
  ) {
    return err(
      "Somente quem criou a reunião no Google Calendar pode repetir a sincronização.",
      "forbidden",
    );
  }

  const sendInvites =
    options?.sendInvites ?? meeting.google_calendar_send_invites ?? false;

  const attendeeIds = meeting.attendees.map((a) => a.id);
  const mode = meeting.google_event_id ? "update" : "create";

  const result = await syncMeetingWithGoogleCalendar({
    meetingId,
    actorUserId: userResult.data.id,
    authz: {
      kind: "user",
      actorUserId: userResult.data.id,
      enforceCreator: true,
    },
    mode,
    sendInvites,
    attendeeIds,
  });

  if (!result.ok && result.status === "forbidden") {
    return err(result.error, "forbidden");
  }

  revalidatePath(`/operations/${meeting.operation_id}/meetings/${meetingId}`);
  revalidatePath(`/operations/${meeting.operation_id}`);
  return ok({ operationId: meeting.operation_id });
}