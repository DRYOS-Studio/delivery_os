import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("accounts-payable-generate filtra custos anulados", () => {
  it("aplica voided_at IS NULL na leitura de operation_costs", () => {
    const src = readFileSync(
      join(
        import.meta.dirname,
        "accounts-payable-generate.ts",
      ),
      "utf8",
    );
    expect(src).toContain('.is("voided_at", null)');
  });
});