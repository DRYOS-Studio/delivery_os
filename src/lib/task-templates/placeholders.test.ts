import { describe, expect, it } from "vitest";
import { calendarDateInTimeZone } from "@/lib/tasks/due-badge";
import {
  addDaysIso,
  applyTemplatePlaceholders,
  dueDateFromD0,
} from "@/lib/task-templates/placeholders";

describe("applyTemplatePlaceholders", () => {
  it("replaces bracket and mustache cliente markers", () => {
    expect(applyTemplatePlaceholders("Onboard [cliente]", "Acme")).toBe(
      "Onboard Acme",
    );
    expect(applyTemplatePlaceholders("Brief {{cliente}}", "Acme")).toBe(
      "Brief Acme",
    );
  });

  it("leaves text when client name empty", () => {
    expect(applyTemplatePlaceholders("[cliente] kickoff", "")).toBe(
      "[cliente] kickoff",
    );
  });
});

describe("addDaysIso", () => {
  it("offsets from base date", () => {
    expect(addDaysIso("2026-01-10", 5)).toBe("2026-01-15");
  });
});

describe("dueDateFromD0", () => {
  it("D0 Seg 28/12/2026", () => {
    const d0 = "2026-12-28";
    expect(dueDateFromD0(d0, 0)).toBe("2026-12-28");
    expect(dueDateFromD0(d0, 1)).toBe("2026-12-29");
    expect(dueDateFromD0(d0, 3)).toBe("2026-12-31");
    expect(dueDateFromD0(d0, 5)).toBe("2027-01-04");
  });

  it("D0 Qua 30/12/2026", () => {
    const d0 = "2026-12-30";
    expect(dueDateFromD0(d0, 0)).toBe("2026-12-30");
    expect(dueDateFromD0(d0, 1)).toBe("2026-12-31");
    expect(dueDateFromD0(d0, 3)).toBe("2027-01-04");
    expect(dueDateFromD0(d0, 5)).toBe("2027-01-04");
  });

  it("D0 Qui 31/12/2026", () => {
    const d0 = "2026-12-31";
    expect(dueDateFromD0(d0, 0)).toBe("2026-12-31");
    expect(dueDateFromD0(d0, 1)).toBe("2027-01-01");
    expect(dueDateFromD0(d0, 3)).toBe("2027-01-04");
    expect(dueDateFromD0(d0, 5)).toBe("2027-01-05");
  });

  it("D0 Sex 01/01/2027", () => {
    const d0 = "2027-01-01";
    expect(dueDateFromD0(d0, 0)).toBe("2027-01-01");
    expect(dueDateFromD0(d0, 1)).toBe("2027-01-04");
    expect(dueDateFromD0(d0, 3)).toBe("2027-01-04");
    expect(dueDateFromD0(d0, 5)).toBe("2027-01-06");
  });

  it("D0 Sáb 02/01/2027", () => {
    const d0 = "2027-01-02";
    expect(dueDateFromD0(d0, 0)).toBe("2027-01-04");
    expect(dueDateFromD0(d0, 1)).toBe("2027-01-04");
    expect(dueDateFromD0(d0, 3)).toBe("2027-01-05");
    expect(dueDateFromD0(d0, 5)).toBe("2027-01-07");
  });
});

describe("today em America/Sao_Paulo", () => {
  it("22h em Brasília usa o dia corrente local", () => {
    const now = new Date("2026-12-28T01:00:00.000Z");
    expect(calendarDateInTimeZone(now, "America/Sao_Paulo")).toBe("2026-12-27");
    const late = new Date("2026-12-28T03:00:00.000Z");
    expect(calendarDateInTimeZone(late, "America/Sao_Paulo")).toBe("2026-12-28");
    const hour22 = new Date("2026-12-29T01:00:00.000Z");
    expect(calendarDateInTimeZone(hour22, "America/Sao_Paulo")).toBe("2026-12-28");
  });
});