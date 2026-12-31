import { createHash } from "node:crypto";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { validateZapsignWebhookSecret } from "@/lib/integrations/zapsign/webhook-auth";
import { ZAPSIGN_MAX_PDF_BYTES, ZAPSIGN_SIGN_DEADLINE_MS } from "@/lib/integrations/zapsign/config";
import { applyZapsignDocumentToContract } from "@/lib/integrations/zapsign/apply-document-state";
import { processZapsignWebhook } from "@/lib/integrations/zapsign/process-webhook";
import { downloadSignedContractPdf } from "@/lib/integrations/zapsign/download-signed-file";
import {
  buildZapsignWebhookDedupeKey,
  readZapsignWebhookEventType,
  redactZapsignWebhookPayload,
  ZAPSIGN_WEBHOOK_FIXTURES,
} from "@/lib/integrations/zapsign/webhook-payload";
import { fetchSignedPdfWithSizeLimit } from "@/lib/integrations/zapsign/safe-signed-file-fetch";

vi.mock("@/lib/integrations/zapsign/client", () => ({
  zapsignGetDocument: vi.fn(),
  payloadSandboxMatchesEnv: () => true,
}));

const zapsignGetDocument = vi.mocked(
  (await import("@/lib/integrations/zapsign/client")).zapsignGetDocument,
);

const S3_PDF = "https://zapsign.s3.amazonaws.com/demo/signed.pdf";

function buildSupabase(options: {
  contract?: Record<string, unknown> | null;
  existingEvent?: { id: string; status: string } | null;
}) {
  const updates: unknown[] = [];
  const insertedPayloads: unknown[] = [];
  const supabase = {
    from: (table: string) => {
      if (table === "zapsign_webhook_events") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: options.existingEvent ?? null, error: null }),
            }),
          }),
          insert: async (row: unknown) => {
            insertedPayloads.push((row as { payload: unknown }).payload);
            return { error: null };
          },
          update: (row: unknown) => {
            insertedPayloads.push((row as { payload?: unknown }).payload);
            return { eq: async () => ({ error: null }) };
          },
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
  return { supabase: supabase as never, updates, insertedPayloads };
}

describe("webhook payload ZapSign", () => {
  it("lê event_type e fallback event", () => {
    expect(readZapsignWebhookEventType(ZAPSIGN_WEBHOOK_FIXTURES.docSignedPartial)).toBe(
      "doc_signed",
    );
    expect(readZapsignWebhookEventType({ event: "doc_refused", token: "x" })).toBe("doc_refused");
  });

  it("dedupe usa signer_who_signed.token", () => {
    const key = buildZapsignWebhookDedupeKey(ZAPSIGN_WEBHOOK_FIXTURES.docSignedPartial);
    expect(key).toBe(
      `7b2ccf0d-7d0a-4f8e-9a1b-2c3d4e5f6a7b:doc_signed:a1b2c3d4-e5f6-7890-abcd-ef1234567890`,
    );
  });

  it("redige payload sem dados sensíveis", () => {
    const redacted = redactZapsignWebhookPayload(ZAPSIGN_WEBHOOK_FIXTURES.docSignedPartial);
    expect(redacted.signer_token).toBe("a1b2c3d4-e5f6-7890-abcd-ef1234567890");
    expect(redacted).not.toHaveProperty("signer_who_signed");
    expect(JSON.stringify(redacted)).not.toContain("rep.demo@example.test");
  });
});

describe("processZapsignWebhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("processa doc_signed real (event_type) e consulta API", async () => {
    zapsignGetDocument.mockResolvedValue({
      token: ZAPSIGN_WEBHOOK_FIXTURES.docSignedPartial.token!,
      status: "pending",
      signers: [
        { token: "a1", sign_url: "u", status: "signed" },
        { token: "b", sign_url: "u", status: "new" },
      ],
    });
    const { supabase } = buildSupabase({
      contract: {
        id: "c1",
        client_id: "cl1",
        status: "aguardando_assinatura",
        storage_path: "p",
        filename: "f.pdf",
        signature_status: "pending",
        zapsign_doc_token: ZAPSIGN_WEBHOOK_FIXTURES.docSignedPartial.token,
      },
    });
    const result = await processZapsignWebhook(ZAPSIGN_WEBHOOK_FIXTURES.docSignedPartial, supabase);
    expect(result.httpStatus).toBe(200);
    if (result.httpStatus === 200) expect(result.duplicate).toBe(false);
    expect(zapsignGetDocument).toHaveBeenCalled();
  });

  it("event legado só com event é ignorado sem event_type", async () => {
    const { supabase, insertedPayloads } = buildSupabase({ contract: null });
    await processZapsignWebhook({ token: "t1" }, supabase);
    const logged = insertedPayloads[0] as { event_type?: string };
    expect(logged.event_type).toBeUndefined();
  });

  it("idempotência ignora processed; error permite reprocessar", async () => {
    zapsignGetDocument.mockResolvedValue({
      token: "doc1",
      status: "recusado",
      signers: [],
    });
    const processed = buildSupabase({
      existingEvent: { id: "e1", status: "processed" },
    });
    const r1 = await processZapsignWebhook(ZAPSIGN_WEBHOOK_FIXTURES.docRefused, processed.supabase);
    expect(r1).toEqual({ httpStatus: 200, duplicate: true });

    const errored = buildSupabase({
      existingEvent: { id: "e2", status: "error" },
      contract: {
        id: "c1",
        client_id: "cl1",
        status: "aguardando_assinatura",
        storage_path: "p",
        filename: "f.pdf",
        signature_status: "pending",
        zapsign_doc_token: ZAPSIGN_WEBHOOK_FIXTURES.docRefused.token,
      },
    });
    const r2 = await processZapsignWebhook(ZAPSIGN_WEBHOOK_FIXTURES.docRefused, errored.supabase);
    if (r2.httpStatus === 200) expect(r2.duplicate).toBe(false);
  });
});

describe("applyZapsignDocumentToContract", () => {
  it("encerrado não muda status comercial", async () => {
    const { supabase, updates } = buildSupabase({ contract: null });
    await applyZapsignDocumentToContract(
      supabase,
      {
        id: "c1",
        client_id: "cl1",
        status: "encerrada",
        storage_path: "x",
        filename: "f.pdf",
        signature_status: "signed",
      },
      { token: "d", status: "pending", signers: [] },
      "doc_signed",
    );
    expect(updates).toEqual([{ signature_last_checked_at: expect.any(String) }]);
  });

  it("signed_pending_file não expira para rascunho", async () => {
    const { supabase, updates } = buildSupabase({ contract: null });
    await applyZapsignDocumentToContract(
      supabase,
      {
        id: "c1",
        client_id: "cl1",
        status: "aguardando_assinatura",
        storage_path: "x",
        filename: "f.pdf",
        signature_status: "signed_pending_file",
      },
      { token: "d", status: "pending", signers: [] },
      "doc_expired",
    );
    const expired = updates.some(
      (u) => (u as { signature_status?: string }).signature_status === "expired",
    );
    expect(expired).toBe(false);
  });
});

describe("downloadSignedContractPdf", () => {
  it("usa host permitido e limita tamanho no stream", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        status: 200,
        ok: true,
        body: {
          getReader: () => {
            let sent = false;
            return {
              read: async () => {
                if (sent) return { done: true, value: undefined };
                sent = true;
                return { done: false, value: new Uint8Array([4, 5, 6]) };
              },
              cancel: async () => undefined,
            };
          },
        },
        headers: { get: () => null },
      })),
    );
    const bytes = await fetchSignedPdfWithSizeLimit(S3_PDF);
    expect(bytes).toEqual(Uint8Array.of(4, 5, 6));
    const upload = vi.fn(async () => ({ error: null }));
    const result = await downloadSignedContractPdf("doc", "cl", "c1", S3_PDF, upload);
    expect(result.ok).toBe(true);
    vi.unstubAllGlobals();
  });

  it("rejeita host não allowlisted", async () => {
    await expect(fetchSignedPdfWithSizeLimit("https://evil.test/a.pdf")).rejects.toThrow(
      /não permitido/,
    );
  });
});

describe("regras de produto", () => {
  it("prazo 7×24h em ms", () => {
    expect(ZAPSIGN_SIGN_DEADLINE_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it("limite ZapSign 10 MB", () => {
    expect(ZAPSIGN_MAX_PDF_BYTES).toBe(10 * 1024 * 1024);
  });
});

describe("validateZapsignWebhookSecret", () => {
  it("aceita valor correto", () => {
    expect(validateZapsignWebhookSecret("top-secret", "top-secret")).toBe(true);
  });
});