import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("task status helper grants migration", () => {
  it("grants EXECUTE on catalog helpers used by manage_task_completed_at", () => {
    const sql = readFileSync(
      join(
        process.cwd(),
        "supabase/migrations/20261221201000_task_status_helper_grants.sql",
      ),
      "utf8",
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.task_status_is_done\(text\) TO authenticated, service_role/,
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.task_status_is_open\(text\) TO authenticated, service_role/,
    );
    expect(sql).toContain("NOTIFY pgrst, 'reload schema'");
  });
});