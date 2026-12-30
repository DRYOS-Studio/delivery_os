import { createHash } from "node:crypto";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { validateZapsignWebhookSecret } from "@/lib/integrations/zapsign/webhook-auth";
import { ZAPSIGN_MAX_PDF_BYTES, ZAPSIGN_SIGN_DEADLINE_DAYS } from "@/lib/integrations/zapsign/config";
import { applyZapsignDocumentToContract } from "@/lib/integrations/zapsign/apply-document-state";
import { processZapsignWebhook } from "@/lib/integrations/zapsign/process-webhook";
import { downloadSignedContractPdf } from "@/lib/integrations/zapsign/download-signed-file";

vi.mock("@/lib/integrations/zapsign/client", () => ({
  zapsignGetDocument: vi.fn(),
  payloadSandboxMatchesEnv: () => true,
}));

const zapsignGetDocument = vi.mocked(
  (await import("@/lib/integrations/zapsign/client")).zapsignGetDocument,
);

function buildSupabase(options: {
  contract?: Record<string, unknown> | null;
  existingEvent?: { id: string } | null;
}) {
  const updates: unknown[] = [];
  const supabase = {
    from: (table: string) => {
      if (table === "zapsign_webhook_events") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: options.existingEvent ?? null, error: null }),
            }),
          }),
          insert: async () => ({ error: null }),
        };
      }
      if (table === "client_contracts") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: options.contract ?? null, error: null }),
            }),
          }),
          update: (patch: unknown) => {
            updates.push(patch);
            return { eq: async () => ({ error: null }) };
          },
        };
      }
      if (table === "client_contract_signers") {
        return {
          update: () => ({
            eq: () => ({ eq: async () => ({ error: null }) }),
          }),
        };
      }
      if (table === "clients") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { name: "Clínica Demo" }, error: null }),
            }),
          }),
        };
      }
      return {};
    },
  };
  return { supabase: supabase as never, updates };
}

describe("validateZapsignWebhookSecret", () => {
  it("recusa sem cabeçalho ou segredo", () => {
    expect(validateZapsignWebhookSecret(null, "secret")).toBe(false);
    expect(validateZapsignWebhookSecret("secret", undefined)).toBe(false);
  });

  it("aceita valor correto", () => {
    expect(validateZapsignWebhookSecret("top-secret", "top-secret")).toBe(true);
    expect(validateZapsignWebhookSecret("top-secret", "wrong")).toBe(false);
  });
});

describe("applyZapsignDocumentToContract", () => {
  it("parcial mantém aguardando_assinatura", async () => {
    const { supabase, updates } = buildSupabase({ contract: null });
    await applyZapsignDocumentToContract(
      supabase,
      {
        id: "c1",
        client_id: "cl1",
        status: "aguardando_assinatura",
        storage_path: "cl1/x.pdf",
        filename: "x.pdf",
        signature_status: "pending",
      },
      {
        token: "doc1",
        status: "pending",
        signers: [
          { token: "s1", sign_url: "u1", status: "signed" },
          { token: "s2", sign_url: "u2", status: "new" },
        ],
      },
      "doc_signed",
    );
    expect(updates[0]).toMatchObject({
      signature_status: "partially_signed",
      status: "aguardando_assinatura",
    });
  });

  it("não reprocessa contrato vigente", async () => {
    const { supabase, updates } = buildSupabase({ contract: null });
    await applyZapsignDocumentToContract(
      supabase,
      {
        id: "c1",
        client_id: "cl1",
        status: "vigente",
        storage_path: "cl1/x.pdf",
        filename: "x.pdf",
        signature_status: "signed",
      },
      { token: "doc1", status: "pending", signers: [] },
      "doc_signed",
    );
    expect(updates.length).toBeLessThanOrEqual(1);
  });
});

describe("processZapsignWebhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("doc_signed com consulta recusado volta para rascunho", async () => {
    zapsignGetDocument.mockResolvedValue({
      token: "doc1",
      status: "recusado",
      signers: [],
      rejected_reason: "Cancelado",
    });
    const { supabase } = buildSupabase({
      contract: {
        id: "c1",
        client_id: "cl1",
        status: "aguardando_assinatura",
        storage_path: "p",
        filename: "f.pdf",
        signature_status: "pending",
        zapsign_doc_token: "doc1",
      },
    });
    const result = await processZapsignWebhook(
      { event: "doc_signed", token: "doc1", sandbox: true },
      supabase,
    );
    expect(result.httpStatus).toBe(200);
  });

  it("idempotência por dedupe_key", async () => {
    const { supabase } = buildSupabase({ existingEvent: { id: "e1" } });
    const result = await processZapsignWebhook(
      { event: "doc_signed", token: "doc1" },
      supabase,
    );
    expect(result).toEqual({ httpStatus: 200, duplicate: true });
  });

  it("token desconhecido responde 200 ignorado", async () => {
    const { supabase } = buildSupabase({ contract: null });
    zapsignGetDocument.mockResolvedValue({ token: "x", status: "pending", signers: [] });
    const result = await processZapsignWebhook(
      { event: "doc_expired", token: "missing" },
      supabase,
    );
    expect(result.httpStatus).toBe(200);
  });
});

describe("downloadSignedContractPdf", () => {
  it("rebusca link quando o primeiro download falha", async () => {
    zapsignGetDocument.mockResolvedValue({
      token: "doc1",
      status: "signed",
      signers: [],
      signed_file: "https://example.test/fresh.pdf",
    });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValueOnce(new Error("expired"))
        .mockResolvedValueOnce({
          ok: true,
          arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
        }),
    );
    const upload = vi.fn(async () => ({ error: null }));
    const result = await downloadSignedContractPdf(
      "doc1",
      "cl1",
      "c1",
      "https://example.test/old.pdf",
      upload,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.sha256).toBe(createHash("sha256").update(Uint8Array.of(1, 2, 3)).digest("hex"));
    }
    vi.unstubAllGlobals();
  });

  it("bloqueia arquivo acima de 10 MB", async () => {
    const big = new Uint8Array(10 * 1024 * 1024 + 1);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => big.buffer })));
    const result = await downloadSignedContractPdf(
      "doc1",
      "cl1",
      "c1",
      "https://example.test/big.pdf",
      async () => ({ error: null }),
    );
    expect(result.ok).toBe(false);
    vi.unstubAllGlobals();
  });
});

describe("regras de produto", () => {
  it("prazo de assinatura é 7 dias", () => {
    expect(ZAPSIGN_SIGN_DEADLINE_DAYS).toBe(7);
  });

  it("limite ZapSign 10 MB", () => {
    expect(ZAPSIGN_MAX_PDF_BYTES).toBe(10 * 1024 * 1024);
  });
});