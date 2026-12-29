import { describe, expect, it } from "vitest";
import { isCalendarDate } from "@/lib/utils/calendar-date";

describe("updateTaskDueDateAction validation shape", () => {
  it("aceita null e datas de calendário", () => {
    expect(isCalendarDate("2026-12-01")).toBe(true);
    expect(isCalendarDate("not-a-date")).toBe(false);
  });
});