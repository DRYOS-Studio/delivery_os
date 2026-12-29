import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * @supabase/supabase-js ^2.105.4 / @supabase/auth-js: JWKS em GLOBAL_JWKS indexado
 * por storageKey — sobrevive entre clients na mesma instância Node (warm proxy).
 * Não sobrevive entre cold starts isolados (cada invoke pode refetch JWKS uma vez).
 */
describe("JWKS cache (supabase-js instalado)", () => {
  it("usa GLOBAL_JWKS compartilhado no módulo GoTrueClient", () => {
    const clientPath = path.resolve(
      import.meta.dirname,
      "../../../node_modules/@supabase/auth-js/dist/module/GoTrueClient.js",
    );
    const src = fs.readFileSync(clientPath, "utf8");
    expect(src).toContain("const GLOBAL_JWKS = {}");
    expect(src).toContain("GLOBAL_JWKS[this.storageKey]");
    expect(src).toContain("JWKS_TTL");
  });
});