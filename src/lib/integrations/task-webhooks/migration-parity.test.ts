import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATION_NAME = "20261230150000_task_webhook_outbound.sql";

describe("task webhook migration parity (deploy manual)", () => {
  it("docs/migrations-pending espelha supabase/migrations byte a byte", () => {
    const canonical = readFileSync(
      join(process.cwd(), "supabase/migrations", MIGRATION_NAME),
      "utf8",
    );
    const pending = readFileSync(
      join(process.cwd(), "docs/migrations-pending", MIGRATION_NAME),
      "utf8",
    );
    expect(pending).toBe(canonical);
  });
});