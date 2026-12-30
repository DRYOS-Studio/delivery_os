import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function readTaskWebhookSqlFiles(): string[] {
  const roots = [
    join(process.cwd(), "supabase/migrations"),
    join(process.cwd(), "docs/migrations-pending"),
  ];
  const out: string[] = [];
  for (const root of roots) {
    for (const name of readdirSync(root)) {
      if (name.includes("task_webhook")) {
        out.push(readFileSync(join(root, name), "utf8"));
      }
    }
  }
  return out;
}

const WEBHOOK_TS_PATHS = [
  "src/lib/integrations/task-webhooks/dispatch.ts",
  "src/lib/integrations/task-webhooks/payload.ts",
  "src/lib/actions/task-webhook-destinations.ts",
  "src/lib/mcp/tools/task-webhook-tools.ts",
];

const HOTFIX_PATH =
  "supabase/migrations/20261230170000_fix_task_webhook_actor_name.sql";

describe("task webhook column references", () => {
  const sqlBundle = readTaskWebhookSqlFiles().join("\n\n");
  const hotfixSql = readFileSync(join(process.cwd(), HOTFIX_PATH), "utf8");

  it("hotfix SQL não referencia profiles.display_name e recria actor com profiles.name", () => {
    expect(hotfixSql).not.toMatch(
      /SELECT\s+p\.display_name\s+FROM\s+public\.profiles/i,
    );
    expect(hotfixSql).toMatch(/SELECT\s+p\.name\s+INTO\s+v_display/i);
    expect(hotfixSql).toContain("task_webhook_enqueue_errors");
  });

  it("nenhum SQL de webhook novo em migrations-pending repete p.display_name em profiles", () => {
    const pendingDir = join(process.cwd(), "docs/migrations-pending");
    for (const name of readdirSync(pendingDir)) {
      if (!name.includes("task_webhook") || name.startsWith("20261230150000")) {
        continue;
      }
      const pending = readFileSync(join(pendingDir, name), "utf8");
      expect(pending).not.toMatch(
        /SELECT\s+p\.display_name\s+FROM\s+public\.profiles/i,
      );
    }
  });

  it("SQL de webhook usa apenas colunas esperadas em tasks/comments (grep contrato)", () => {
    expect(sqlBundle).toMatch(/NEW\.status/);
    expect(sqlBundle).toMatch(/public\.tasks\b/);
    expect(sqlBundle).not.toMatch(/\btasks\.\s*display_name\b/i);
    expect(sqlBundle).not.toMatch(/\bprofiles\.\s*title\b/i);
  });

  it("TypeScript do webhook não consulta profiles.display_name", () => {
    for (const rel of WEBHOOK_TS_PATHS) {
      const src = readFileSync(join(process.cwd(), rel), "utf8");
      expect(src).not.toMatch(/profiles.*display_name/);
      expect(src).not.toMatch(/\.from\(\s*["']profiles["']\s*\)/);
    }
    const dispatch = readFileSync(
      join(process.cwd(), "src/lib/integrations/task-webhooks/dispatch.ts"),
      "utf8",
    );
    expect(dispatch).toContain("persons!fk_task_assignees_person_id ( id, name )");
    expect(dispatch).toContain("client:clients!fk_operations_client_id ( name )");
    expect(dispatch).toContain("operation:operations!fk_tasks_operation_id");
  });
});