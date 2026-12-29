import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { HOME_FRENTE_STALENESS_DAYS } from "@/lib/db/queries/frentes";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../..");

describe("frentes sem atualização na Home", () => {
  it("usa corte de 14 dias alinhado ao selo crítico", () => {
    expect(HOME_FRENTE_STALENESS_DAYS).toBe(14);
  });

  it("listFrentesNeedingAttention filtra operação ativa de entrega", () => {
    const sql = readFileSync(
      join(root, "src/lib/db/queries/frentes.ts"),
      "utf8",
    );
    expect(sql).toContain("HOME_FRENTE_STALENESS_DAYS");
    expect(sql).toContain('eq("operation.is_delivery", true)');
    expect(sql).toContain('in("operation.status", ACTIVE_STATUSES)');
  });
});