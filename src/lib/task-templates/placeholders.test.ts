import { describe, expect, it } from "vitest";
import { addDaysIso, applyTemplatePlaceholders } from "@/lib/task-templates/placeholders";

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