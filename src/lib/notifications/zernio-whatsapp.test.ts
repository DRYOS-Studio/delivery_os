import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { sendZernioWhatsAppTemplate } from "./zernio-whatsapp";

function mockAdmin() {
  const insert = vi.fn().mockResolvedValue({ error: null });
  return {
    from: vi.fn().mockReturnValue({ insert }),
    _insert: insert,
  };
}

describe("sendZernioWhatsAppTemplate", () => {
  const env = process.env;

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = { ...env };
  });

  afterEach(() => {
    process.env = env;
  });

  it("no-ops gracefully when Zernio is not configured", async () => {
    delete process.env.ZERNIO_API_KEY;
    delete process.env.ZERNIO_WHATSAPP_ACCOUNT_ID;
    const admin = mockAdmin();
    const result = await sendZernioWhatsAppTemplate({
      eventType: "whatsapp_task_assigned",
      operationId: "op-1",
      taskId: "task-1",
      personId: "person-1",
      phoneE164: "+5521996336402",
      templateName: "deliveryos_tarefa_atribuida",
      templateParams: ["Ana", "Cliente — Op", "Título", "Sem prazo"],
      supabaseAdmin: admin as never,
    });
    expect(result).toMatchObject({ ok: true, skipped: true });
    expect(admin.from).not.toHaveBeenCalled();
  });

  it("posts template and logs on success", async () => {
    process.env.ZERNIO_API_KEY = "test-key";
    process.env.ZERNIO_WHATSAPP_ACCOUNT_ID = "acct-1";
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true }), { status: 201 }),
    );
    const admin = mockAdmin();

    const result = await sendZernioWhatsAppTemplate({
      eventType: "whatsapp_task_assigned",
      operationId: "op-1",
      taskId: "task-1",
      personId: "person-1",
      phoneE164: "+5521996336402",
      templateName: "deliveryos_tarefa_atribuida",
      templateParams: ["Ana", "Cliente — Op", "Título", "01/01/2026"],
      supabaseAdmin: admin as never,
    });

    expect(result).toMatchObject({ ok: true, status: 201 });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain("/v1/inbox/conversations");
    expect((init as RequestInit).headers).toMatchObject({
      Authorization: "Bearer test-key",
    });
    expect(admin._insert).toHaveBeenCalled();
  });
});