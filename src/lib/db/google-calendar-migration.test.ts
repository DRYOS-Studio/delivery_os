import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("google calendar migration", () => {
  it("define conexão por usuário, proteção de colunas e convites default off", () => {
    const sql = readFileSync(
      "supabase/migrations/20261230190000_google_calendar_integration.sql",
      "utf8",
    );
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.google_calendar_connections");
    expect(sql).not.toContain("DROP TABLE IF EXISTS public.google_calendar_connections");
    expect(sql).toContain("user_id uuid PRIMARY KEY");
    expect(sql).toContain("google_calendar_send_invites boolean NOT NULL DEFAULT false");
    expect(sql).toContain("google_calendar_creator_user_id");
    expect(sql).toContain("meetings_reject_client_google_calendar_write");
    expect(sql).toContain("trg_meetings_protect_google_calendar");
    expect(sql).toContain("google_calendar_fields_readonly");
    expect(sql).toContain("google_calendar_orphan_events");
    expect(sql).toContain("reconnect_required_at");
    expect(sql).toContain("user_id = auth.uid()");
  });
});