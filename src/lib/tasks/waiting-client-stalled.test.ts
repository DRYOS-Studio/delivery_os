import { describe, expect, it } from "vitest";
import {
  latestWaitingClientSinceFromEvents,
  mergeWaitingClientSince,
  stalledDaysSince,
  stalledLabel,
} from "@/lib/tasks/waiting-client-stalled";
import { TASKS_TIME_ZONE, calendarDateInTimeZone } from "@/lib/tasks/due-badge";

describe("waiting-client-stalled", () => {
  it("usa o evento waiting_client mais recente por tarefa", () => {
    const map = latestWaitingClientSinceFromEvents([
      {
        subjectId: "t1",
        createdAt: "2026-01-10T15:00:00Z",
        newValue: "doing",
      },
      {
        subjectId: "t1",
        createdAt: "2026-01-08T10:00:00Z",
        newValue: "waiting_client",
      },
      {
        subjectId: "t1",
        createdAt: "2026-01-05T10:00:00Z",
        newValue: "waiting_client",
      },
    ]);
    expect(map.t1).toBe("2026-01-08T10:00:00Z");
  });

  it("fallback para created_at quando não há evento", () => {
    const merged = mergeWaitingClientSince(
      ["t1"],
      {},
      { t1: "2026-01-01T00:00:00Z" },
    );
    expect(merged.t1).toBe("2026-01-01T00:00:00Z");
  });

  it("calcula dias corridos em São Paulo", () => {
    const today = "2026-01-10";
    const since = "2026-01-08T23:30:00Z";
    const days = stalledDaysSince(since, today, TASKS_TIME_ZONE);
    const sinceYmd = calendarDateInTimeZone(new Date(since), TASKS_TIME_ZONE);
    expect(sinceYmd).toBe("2026-01-08");
    expect(days).toBe(2);
    expect(stalledLabel(0)).toBe("Parado hoje");
    expect(stalledLabel(3)).toBe("Parado há 3 dias");
  });
});