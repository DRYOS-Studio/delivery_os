import { describe, expect, it } from "vitest";
import { buildApplyPreview } from "@/lib/task-templates/apply-template";

describe("buildApplyPreview", () => {
  it("returns null due date when item has no due_offset_days", () => {
    const preview = buildApplyPreview(
      [
        {
          id: "11111111-1111-4111-8111-111111111111",
          parent_item_id: null,
          title: "Kickoff",
          description: null,
          task_kind: "general",
          due_offset_days: null,
          default_status: "todo",
          sort_order: 0,
        },
      ],
      "Acme",
      "2026-12-28",
    );
    expect(preview[0]?.dueDate).toBeNull();
  });
});