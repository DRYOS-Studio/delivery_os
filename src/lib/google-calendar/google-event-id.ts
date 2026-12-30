/** IDs de evento Google Calendar: [a-v0-9]{5,1024} (base32hex). UUID sem hífens é válido. */
export function meetingIdToGoogleEventId(meetingId: string): string {
  const id = meetingId.replace(/-/g, "").toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(id)) {
    throw new Error("meetingId inválido para ID de evento Google.");
  }
  return id;
}