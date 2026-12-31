import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(process.cwd(), "supabase/migrations/20261230180000_zapsign_client_contract_signature.sql"),
  "utf8",
);

const COLUMN_REFS = [
  "zapsign_doc_token",
  "zapsign_env",
  "signature_status",
  "signature_sent_at",
  "signature_completed_at",
  "signature_last_checked_at",
  "signature_error",
  "signed_file_sha256",
  "original_storage_path",
] as const;

describe("migration 20261230180000 zapsign signature", () => {
  it("todas as colunas referenciadas existem no SQL", () => {
    for (const col of COLUMN_REFS) {
      expect(sql).toContain(col);
    }
  });

  it("RLS admin nas tabelas novas e REVOKE anon", () => {
    expect(sql).toContain("client_contract_signers_admin_all");
    expect(sql).toContain("zapsign_webhook_events_admin_select");
    expect(sql).toMatch(
      /REVOKE ALL ON TABLE public\.client_contract_signers FROM PUBLIC, anon/,
    );
    expect(sql).toMatch(/REVOKE ALL ON TABLE public\.zapsign_webhook_events FROM PUBLIC, anon/);
  });

  it("colunas batem com types gerados", () => {
    const types = readFileSync(join(process.cwd(), "src/lib/db/types.ts"), "utf8");
    for (const col of COLUMN_REFS) {
      expect(types).toContain(col);
    }
    expect(types).toContain("client_contract_signers:");
    expect(types).toContain("zapsign_webhook_events:");
  });
});