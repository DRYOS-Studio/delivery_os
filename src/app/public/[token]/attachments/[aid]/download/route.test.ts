import { beforeEach, describe, expect, it, vi } from "vitest";

const link = { id: "link-1", operationId: "op-1" };

vi.mock("@/lib/db/queries/publicLinks", () => ({
  getPublicLinkByToken: vi.fn(async (token: string) =>
    token === "00000000-0000-4000-8000-000000000099" ? link : null,
  ),
}));

const adminMocks = vi.hoisted(() => {
  const createSignedUrl = vi.fn();
  const attachmentMaybeSingle = vi.fn();
  const meetingMaybeSingle = vi.fn();
  return {
    createSignedUrl,
    attachmentMaybeSingle,
    meetingMaybeSingle,
    attachment: null as Record<string, unknown> | null,
    meeting: null as { visibility: string } | null,
  };
});

vi.mock("@/lib/db/client", () => ({
  createAdmin: () => ({
    from: (table: string) => {
      if (table === "attachments") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: adminMocks.attachmentMaybeSingle,
            }),
          }),
        };
      }
      if (table === "meetings") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: adminMocks.meetingMaybeSingle,
            }),
          }),
        };
      }
      return {};
    },
    storage: {
      from: () => ({
        createSignedUrl: adminMocks.createSignedUrl,
      }),
    },
  }),
}));

import { GET } from "@/app/public/[token]/attachments/[aid]/download/route";

const token = "00000000-0000-4000-8000-000000000099";
const aid = "00000000-0000-4000-8000-0000000000aa";

describe("download público de anexo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminMocks.attachmentMaybeSingle.mockImplementation(async () => ({
      data: adminMocks.attachment,
      error: null,
    }));
    adminMocks.meetingMaybeSingle.mockImplementation(async () => ({
      data: adminMocks.meeting,
      error: null,
    }));
    adminMocks.createSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://signed.example/file" },
      error: null,
    });
  });

  it("404 para anexo interno, outra operação ou reunião interna", async () => {
    adminMocks.attachment = {
      id: aid,
      operation_id: "op-1",
      meeting_id: null,
      storage_path: "op-1/f.pdf",
      filename: "f.pdf",
      visibility: "interno",
    };
    let res = await GET(new Request("http://x"), {
      params: Promise.resolve({ token, aid }),
    });
    expect(res.status).toBe(404);

    adminMocks.attachment = {
      id: aid,
      operation_id: "op-other",
      meeting_id: null,
      storage_path: "op-other/f.pdf",
      filename: "f.pdf",
      visibility: "cliente",
    };
    res = await GET(new Request("http://x"), {
      params: Promise.resolve({ token, aid }),
    });
    expect(res.status).toBe(404);

    adminMocks.attachment = {
      id: aid,
      operation_id: "op-1",
      meeting_id: "meet-1",
      storage_path: "op-1/f.pdf",
      filename: "f.pdf",
      visibility: "cliente",
    };
    adminMocks.meeting = { visibility: "interno" };
    res = await GET(new Request("http://x"), {
      params: Promise.resolve({ token, aid }),
    });
    expect(res.status).toBe(404);
    expect(adminMocks.createSignedUrl).not.toHaveBeenCalled();
  });
});