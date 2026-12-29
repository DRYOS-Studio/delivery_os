import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../..");

describe("countOpenWaitingClientTasks", () => {
  it("usa embed !inner de operations para filtrar archived_at", () => {
    const src = readFileSync(
      join(root, "src/lib/db/queries/tasks.ts"),
      "utf8",
    );
    expect(src).toMatch(
      /countOpenWaitingClientTasks[\s\S]*operations!fk_tasks_operation_id!inner/,
    );
    expect(src).not.toMatch(
      /listOpenWaitingClientTasksForHome[\s\S]*\.is\("area_id", null\)/,
    );
  });
});