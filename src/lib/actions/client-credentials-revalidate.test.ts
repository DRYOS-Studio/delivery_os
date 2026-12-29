import { describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { createClientCredentialAction } from "@/lib/actions/client-credentials";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  requireUserAction: vi.fn().mockResolvedValue({ ok: true, data: { id: "user" } }),
}));

vi.mock("@/lib/db/queries/client-credentials", () => ({
  createClientCredential: vi.fn().mockResolvedValue({
    id: "5d7942fe-577c-45f4-853f-822c49cbdba6",
    clientId: "881c0252-a269-4296-8af3-d235b3c78efc",
  }),
}));

describe("client-credentials revalidate", () => {
  it("ignora vault_context_operation_id inválido no revalidatePath", async () => {
    vi.mocked(revalidatePath).mockClear();
    const clientId = "881c0252-a269-4296-8af3-d235b3c78efc";
    const form = new FormData();
    form.set("service_name", "Serviço");
    form.set("password", "secret");
    form.set("vault_context_operation_id", "not-a-uuid");

    const res = await createClientCredentialAction(clientId, form);
    expect(res.ok).toBe(true);
    expect(revalidatePath).toHaveBeenCalledWith(`/clients/${clientId}/cofre`);
    expect(revalidatePath).not.toHaveBeenCalledWith(expect.stringContaining("/operations/"));
  });
});