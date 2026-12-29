import {
  TASKS_TIME_ZONE,
  calendarDateInTimeZone,
} from "@/lib/tasks/due-badge";

/** Hora local (0–23) no fuso informado — usado na saudação da Home. */
export function hourInTimeZone(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    hour12: false,
  }).formatToParts(now);
  const hour = parts.find((p) => p.type === "hour")?.value;
  return hour !== undefined ? Number(hour) : now.getHours();
}

export function greetingForHour(hour: number, name: string): string {
  const period = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  return name ? `${period}, ${name}.` : `${period}.`;
}

export function homeTodayYmd(now: Date = new Date()): string {
  return calendarDateInTimeZone(now, TASKS_TIME_ZONE);
}

export function homeGreetingLine(
  name: string,
  now: Date = new Date(),
  timeZone: string = TASKS_TIME_ZONE,
): string {
  return greetingForHour(hourInTimeZone(now, timeZone), name);
}