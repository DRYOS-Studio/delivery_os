import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("google calendar migration", () => {
  it("define conexão por usuário e convites default off em meetings", () => {
    const sql = readFileSync(
      "supabase/migrations/20261230190000_google_calendar_integration.sql",
      "utf8",
    );
    expect(sql).toContain("google_calendar_connections");
    expect(sql).toContain("user_id uuid PRIMARY KEY");
    expect(sql).toContain("google_calendar_sync_status");
    expect(sql).toContain("google_meet_link");
    expect(sql).toContain("google_calendar_send_invites boolean NOT NULL DEFAULT false");
    expect(sql).toContain("google_calendar_creator_user_id");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("user_id = auth.uid()");
    expect(sql).not.toContain("singleton_key");
  });
});