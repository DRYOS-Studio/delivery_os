import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("migration persons_visible_via_operation_members", () => {
  const sql = readFileSync(
    join(
      process.cwd(),
      "supabase/migrations/20261202153000_persons_visible_via_operation_members.sql",
    ),
    "utf8",
  );

  it("libera self via profiles.person_id", () => {
    expect(sql).toContain("p.person_id");
    expect(sql).toContain("auth.uid()");
  });

  it("libera colegas via operation_members", () => {
    expect(sql).toContain("operation_members om_self");
    expect(sql).toContain("operation_members om_other");
  });
});