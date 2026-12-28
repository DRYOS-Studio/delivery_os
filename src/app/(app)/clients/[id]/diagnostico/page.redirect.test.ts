import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("redirect /clients/[id]/diagnostico → /diagnostic", () => {
  it("usa redirect do Next para rota canônica", () => {
    const src = readFileSync(
      join(
        process.cwd(),
        "src/app/(app)/clients/[id]/diagnostico/page.tsx",
      ),
      "utf8",
    );
    expect(src).toContain('redirect(`/clients/${id}/diagnostic`)');
    expect(src).not.toContain("permanentRedirect");
  });
});