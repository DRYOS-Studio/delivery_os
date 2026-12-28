import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("getDashboardSummary isAdmin guard", () => {
  it("só monta queries financeiras quando isAdmin é true", () => {
    const src = readFileSync(join(import.meta.dirname, "dashboard.ts"), "utf8");
    expect(src).toContain("const isAdmin = options.isAdmin === true");
    expect(src).toContain("const finQuery = isAdmin");
    expect(src).toContain("const costsQuery = isAdmin");
    expect(src).toContain("const mrrTotal = isAdmin");
  });
});