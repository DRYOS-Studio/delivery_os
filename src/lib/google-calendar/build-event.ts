export function buildMeetingCalendarDescription(input: {
  deliveryMeetingUrl: string;
  meetLink?: string | null;
}): string {
  const parts: string[] = [];
  if (input.meetLink?.trim()) {
    parts.push(`Google Meet: ${input.meetLink.trim()}`);
  }
  parts.push(`DRYOS Studio: ${input.deliveryMeetingUrl}`);
  return parts.join("\n\n").slice(0, 8000);
}

export function defaultMeetingEndIso(
  scheduledAt: string,
  endedAt: string | null,
): string {
  if (endedAt?.trim()) return endedAt;
  const start = new Date(scheduledAt);
  if (Number.isNaN(start.getTime())) {
    const fallback = new Date();
    fallback.setHours(fallback.getHours() + 1);
    return fallback.toISOString();
  }
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return end.toISOString();
}