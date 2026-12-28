import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("migration operations is_delivery", () => {
  it("adiciona coluna e backfill parcerias-saas", () => {
    const sql = readFileSync(
      join(
        import.meta.dirname,
        "../../../supabase/migrations/20261229120000_operations_is_delivery.sql",
      ),
      "utf8",
    );
    expect(sql).toContain("is_delivery boolean NOT NULL DEFAULT true");
    expect(sql).toContain("slug = 'parcerias-saas'");
    expect(sql).toContain("is_delivery = false");
  });
});