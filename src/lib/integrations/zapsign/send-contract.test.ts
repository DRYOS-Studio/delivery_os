import { describe, expect, it, vi, beforeEach } from "vitest";
import { sendClientContractToZapsign } from "@/lib/integrations/zapsign/send-contract";

vi.mock("@/lib/integrations/zapsign/client", () => ({
  zapsignCreateDocument: vi.fn(),
  ZapsignApiError: class extends Error {},
}));

vi.mock("@/lib/integrations/zapsign/signer-resolution", () => ({
  resolveContractSigners: vi.fn(async () => ({
    ok: true,
    signers: {
      clientName: "Rep Demo",
      clientEmail: "rep@example.test",
      dryosName: "Interno Demo",
      dryosEmail: "dryos@example.test",
    },
  })),
}));

const zapsignCreateDocument = vi.mocked(
  (await import("@/lib/integrations/zapsign/client")).zapsignCreateDocument,
);

type ContractRow = {
  id: string;
  client_id: string;
  status: string;
  start_date: string | null;
  storage_path: string;
  size_bytes: number;
  zapsign_doc_token: string | null;
  signature_status: string | null;
};

function makeSupabase(state: {
  row: ContractRow;
  claimRows: number;
  finalizeRows: number;
}) {
  const updates: Record<string, unknown>[] = [];
  let row = { ...state.row };

  const supabase = {
    storage: {
      from: () => ({
        download: async () => ({ data: new Blob([Uint8Array.of(1, 2, 3)]), error: null }),
      }),
    },
    from: (table: string) => {
      if (table === "client_contracts") {
        return {
          select: () => ({
            eq: (_c: string, _v: string) => ({
              maybeSingle: async () => ({ data: row, error: null }),
            }),
          }),
          update: (patch: Record<string, unknown>) => {
            updates.push(patch);
            const api = {
              eq: () => api,
              or: () => api,
              select: () => ({
                maybeSingle: async () => {
                  if (patch.signature_status === "sending") {
                    if (state.claimRows === 0) return { data: null, error: null };
                    row = { ...row, signature_status: "sending" };
                    return { data: { id: row.id }, error: null };
                  }
                  if (patch.signature_status === "pending") {
                    if (state.finalizeRows === 0) {
                      return { data: null, error: null };
                    }
                    return { data: { id: row.id }, error: null };
                  }
                  return { data: null, error: null };
                },
              }),
            };
            return api;
          },
        };
      }
      if (table === "client_contract_signers") {
        return {
          delete: () => ({ eq: async () => ({ error: null }) }),
          insert: async () => ({ error: null }),
        };
      }
      return {};
    },
  };

  return { supabase: supabase as never, updates };
}

describe("sendClientContractToZapsign", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    zapsignCreateDocument.mockResolvedValue({
      token: "doc-token",
      status: "pending",
      signers: [
        {
          token: "s1",
          sign_url: "https://example.test/s1",
          status: "new",
          name: "Rep Demo",
          email: "rep@example.test",
          order_group: 1,
        },
        {
          token: "s2",
          sign_url: "https://example.test/s2",
          status: "new",
          name: "Interno Demo",
          email: "dryos@example.test",
          order_group: 2,
        },
      ],
    });
  });

  const baseContract: ContractRow = {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    client_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    status: "rascunho",
    start_date: "2026-01-01",
    storage_path: "aaaaaaaa/x.pdf",
    size_bytes: 1024,
    zapsign_doc_token: null,
    signature_status: null,
  };

  it("envia com sucesso após claim atômico", async () => {
    const { supabase, updates } = makeSupabase({
      row: baseContract,
      claimRows: 1,
      finalizeRows: 1,
    });
    const result = await sendClientContractToZapsign(supabase, baseContract.id);
    expect(result.ok).toBe(true);
    expect(zapsignCreateDocument).toHaveBeenCalledOnce();
    expect(updates[0]?.signature_status).toBe("sending");
  });

  it("bloqueia sem start_date", async () => {
    const { supabase } = makeSupabase({
      row: { ...baseContract, start_date: null },
      claimRows: 1,
      finalizeRows: 1,
    });
    const result = await sendClientContractToZapsign(supabase, baseContract.id);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("validation_failed");
    expect(zapsignCreateDocument).not.toHaveBeenCalled();
  });

  it("segundo envio falha quando claim não altera linha", async () => {
    const { supabase } = makeSupabase({
      row: { ...baseContract, signature_status: "pending" },
      claimRows: 0,
      finalizeRows: 0,
    });
    const result = await sendClientContractToZapsign(supabase, baseContract.id);
    expect(result.ok).toBe(false);
    expect(zapsignCreateDocument).not.toHaveBeenCalled();
  });

  it("persiste token em erro após criar documento", async () => {
    const { supabase, updates } = makeSupabase({
      row: baseContract,
      claimRows: 1,
      finalizeRows: 0,
    });
    const result = await sendClientContractToZapsign(supabase, baseContract.id);
    expect(result.ok).toBe(false);
    expect(
      updates.some(
        (u) => u.zapsign_doc_token === "doc-token" && u.signature_status === "error",
      ),
    ).toBe(true);
  });
});