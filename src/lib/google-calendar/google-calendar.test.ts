import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GoogleCalendarApiClient } from "@/lib/google-calendar/api-client";
import {
  buildMeetingCalendarDescription,
  defaultMeetingEndIso,
} from "@/lib/google-calendar/build-event";

describe("buildMeetingCalendarDescription", () => {
  it("só link Delivery e Meet, sem notas de reunião", () => {
    const desc = buildMeetingCalendarDescription({
      deliveryMeetingUrl:
        "https://app.dryos.studio/operations/op1/meetings/m1",
      meetLink: "https://meet.google.com/abc-defg-hij",
    });
    expect(desc).toContain("DRYOS Studio");
    expect(desc).toContain("meet.google.com");
    expect(desc).not.toContain("Notas");
    expect(desc).not.toMatch(/MRR/i);
  });
});

describe("defaultMeetingEndIso", () => {
  it("usa +1h quando sem término", () => {
    const start = "2026-11-26T15:00:00.000Z";
    const end = defaultMeetingEndIso(start, null);
    expect(new Date(end).getTime() - new Date(start).getTime()).toBe(
      60 * 60 * 1000,
    );
  });
});

describe("GoogleCalendarApiClient", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("createEvent envia conferenceDataVersion e sendUpdates", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "evt1",
          htmlLink: "https://calendar.google.com/event?eid=evt1",
          conferenceData: {
            entryPoints: [
              { entryPointType: "video", uri: "https://meet.google.com/abc-defg-hij" },
            ],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    global.fetch = fetchMock;

    const client = new GoogleCalendarApiClient("token", "primary");
    const result = await client.createEvent(
      {
        summary: "Teste",
        description: "Corpo",
        startIso: "2026-11-26T15:00:00.000Z",
        endIso: "2026-11-26T16:00:00.000Z",
        attendeeEmails: ["a@dryos.studio"],
        sendInvites: true,
      },
      { addMeet: true },
    );

    expect(result.id).toBe("evt1");
    expect(result.meetLink).toContain("meet.google.com");
    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl).toContain("conferenceDataVersion=1");
    expect(calledUrl).toContain("sendUpdates=all");
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.conferenceData?.createRequest?.conferenceSolutionKey?.type).toBe(
      "hangoutsMeet",
    );
  });

  it("updateEvent não envia conferenceDataVersion por padrão", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ id: "evt2", htmlLink: "https://calendar.google.com" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    global.fetch = fetchMock;

    const client = new GoogleCalendarApiClient("token", "primary");
    await client.updateEvent(
      "evt2",
      {
        summary: "Atualizado",
        description: "",
        startIso: "2026-11-26T15:00:00.000Z",
        endIso: "2026-11-26T16:00:00.000Z",
        attendeeEmails: [],
        sendInvites: false,
      },
      { addMeet: false },
    );

    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl).not.toContain("conferenceDataVersion");
    expect(calledUrl).toContain("sendUpdates=none");
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.conferenceData).toBeUndefined();
  });

  it("upsertMeetingEvent usa id determinístico no insert", async () => {
    const meetingId = "881c0252-a269-4296-8af3-d235b3c78efc";
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "881c0252a26942968af3d235b3c78efc",
          htmlLink: "https://calendar.google.com",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    global.fetch = fetchMock;
    const client = new GoogleCalendarApiClient("token", "primary");
    await client.upsertMeetingEvent(
      meetingId,
      {
        summary: "X",
        description: "d",
        startIso: "2026-11-26T15:00:00.000Z",
        endIso: "2026-11-26T16:00:00.000Z",
        attendeeEmails: [],
        sendInvites: false,
      },
      { existingGoogleEventId: null, existingMeetLink: null },
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.id).toBe("881c0252a26942968af3d235b3c78efc");
  });

  it("listEvents pede singleEvents e orderBy startTime", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [
            {
              id: "e1",
              summary: "Daily",
              start: { dateTime: "2026-12-30T10:00:00-03:00" },
              end: { dateTime: "2026-12-30T10:30:00-03:00" },
              htmlLink: "https://calendar.google.com/event?eid=e1",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    global.fetch = fetchMock;
    const client = new GoogleCalendarApiClient("token", "primary");
    const items = await client.listEvents({
      timeMinIso: "2026-12-30T00:00:00.000Z",
      timeMaxIso: "2027-01-06T00:00:00.000Z",
    });
    expect(items).toHaveLength(1);
    expect(items[0]?.summary).toBe("Daily");
    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain("singleEvents=true");
    expect(url).toContain("orderBy=startTime");
  });

  it("cancelEvent tolera 404", async () => {
    global.fetch = vi.fn().mockResolvedValue(new Response("", { status: 404 }));

    const client = new GoogleCalendarApiClient("token", "primary");
    await expect(client.cancelEvent("gone", true)).resolves.toBeUndefined();
  });

  it("createEvent propaga falha da API", async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response("quota", { status: 503 }),
    );
    const client = new GoogleCalendarApiClient("token", "primary");
    await expect(
      client.createEvent({
        summary: "X",
        description: "",
        startIso: "2026-11-26T15:00:00.000Z",
        endIso: "2026-11-26T16:00:00.000Z",
        attendeeEmails: [],
        sendInvites: false,
      }),
    ).rejects.toThrow(/Google create event/);
  });
});