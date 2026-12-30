import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("task webhook retry policy (migration contract)", () => {
  const sql = readFileSync(
    join(
      process.cwd(),
      "supabase/migrations/20261230150000_task_webhook_outbound.sql",
    ),
    "utf8",
  );

  it("limita a 5 tentativas no claim e no finish", () => {
    expect(sql).toContain("o.attempt_count < 5");
    expect(sql).toContain("IF v_attempts >= 5 THEN");
  });

  it("usa backoff exponencial a partir de ~90s (1ª retry ~1–2 min)", () => {
    expect(sql).toContain("next_attempt_at = now() + v_backoff");
    expect(sql).toContain("interval '90 seconds'");
    expect(sql).toContain("power(2, greatest(v_attempts - 1, 0))");
  });
});