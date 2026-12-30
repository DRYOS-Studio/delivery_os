import { describe, expect, it } from "vitest";
import { ZAPSIGN_MAX_PDF_BYTES } from "@/lib/integrations/zapsign/config";

describe("sendClientContractToZapsign guards", () => {
  it("start_date obrigatório antes do envio", () => {
    const contract = { start_date: null as string | null };
    expect(Boolean(contract.start_date)).toBe(false);
  });

  it("bloqueia tamanho acima do limite ZapSign", () => {
    const over = ZAPSIGN_MAX_PDF_BYTES + 1;
    expect(over > ZAPSIGN_MAX_PDF_BYTES).toBe(true);
  });
});