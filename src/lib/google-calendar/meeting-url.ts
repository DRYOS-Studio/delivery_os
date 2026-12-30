export function meetingDeliveryUrl(
  operationId: string,
  meetingId: string,
): string {
  const app =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  return `${app.replace(/\/$/, "")}/operations/${operationId}/meetings/${meetingId}`;
}