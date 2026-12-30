import { describe, expect, it } from "vitest";
import { buildTaskWebhookPayload } from "./payload";

describe("buildTaskWebhookPayload", () => {
  const baseTask = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    title: "Entrega mockup",
    status: "in_progress",
    operation_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    frente_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    area_id: null,
    due_date: null,
    priority: null,
    tags: null,
    task_kind: "general",
    parent_task_id: null,
    created_at: "2026-12-30T12:00:00.000Z",
    updated_at: "2026-12-30T12:05:00.000Z",
  } as const;

  it("usa task_new_status do outbox em vez do status atual da tarefa", () => {
    const payload = buildTaskWebhookPayload({
      eventType: "task.status_changed",
      occurredAt: "2026-12-30T12:05:00.000Z",
      appBaseUrl: "https://app.example",
      actorSnapshot: {
        kind: "profile",
        profile_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        display_name: "Ana",
      },
      previousStatus: "todo",
      eventStatus: "done",
      task: {
        ...baseTask,
        status: "in_progress",
        operation: { name: "Core", client: { name: "ACME" } },
        assignees: [],
      },
    });

    expect(payload.task?.status).toBe("done");
    expect(payload.task?.previous_status).toBe("todo");
    expect(payload.event).toBe("task.status_changed");
    expect(payload.task_url).toContain(baseTask.id);
  });
});