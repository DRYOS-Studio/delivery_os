import { describe, expect, it } from "vitest";
import {
  buildMeetingFormPayload,
  formDataToMeetingFormInput,
  meetingFormClientSchema,
  meetingFormSchema,
} from "@/lib/validators/meeting-form";

/** Regressão Zod 4: `.omit()` em schema com `.refine()` quebra na avaliação do módulo. */
describe("meeting-form validators (module + onboarding)", () => {
  it("schemas exportados são utilizáveis", () => {
    expect(meetingFormSchema).toBeDefined();
    expect(meetingFormClientSchema).toBeDefined();
  });

  it("google_calendar_send_invites default false no client e FormData sem campo", () => {
    const client = meetingFormClientSchema.parse({
      title: "Sync",
      scheduled_at: "2026-11-26T15:00:00.000Z",
      visibility: "interno",
      kind: "general",
      attendee_ids: [],
    });
    expect(client.google_calendar_send_invites).toBe(false);

    const fd = new FormData();
    fd.set("title", "Sync");
    fd.set("scheduled_at", "2026-11-26T15:00:00.000Z");
    fd.set("visibility", "interno");
    fd.set("kind", "general");
    const raw = formDataToMeetingFormInput(fd);
    expect(
      meetingFormSchema.safeParse({ ...raw, attendee_ids: [] }).success,
    ).toBe(true);
    expect(raw.google_calendar_send_invites).toBe(false);
  });

  it("parse payload de onboarding no client schema", () => {
    const scheduled = "2026-11-26T15:00:00.000Z";
    const client = meetingFormClientSchema.parse({
      title: "Reunião de onboarding",
      scheduled_at: scheduled,
      visibility: "cliente",
      kind: "onboarding",
      attendee_ids: [],
      agenda_items: [{ title: "", notes: "" }],
      next_steps: [
        { description: "", due_date: "", assignee_person_id: "", frente_id: "" },
      ],
      auto_create_tasks_from_next_steps: true,
    });
    expect(client.kind).toBe("onboarding");
    expect(client.title).toBe("Reunião de onboarding");

    const built = buildMeetingFormPayload(client, "");
    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.data.kind).toBe("onboarding");
      expect(meetingFormSchema.safeParse(built.data).success).toBe(true);
    }
  });
});