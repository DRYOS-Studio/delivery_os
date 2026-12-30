import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = join(import.meta.dirname, "../../..");
const SRC_ROOT = join(REPO_ROOT, "src");

const ALLOWLIST_SUBSTRINGS = [
  "src/lib/utils/money.ts",
  "src/lib/utils/financial-percent.ts",
  "src/lib/financial-privacy/",
  "src/components/financial-privacy/",
  "src/lib/financial-privacy/loose-formatters-allowlist.test.ts",
  "src/test/",
  "src/lib/mcp/",
  "src/lib/dev-fixtures/",
  "src/lib/utils/activity-format.ts",
  "src/lib/client-custom-fields/value.ts",
  ".test.ts",
  ".test.tsx",
];

const PATTERNS = [
  /Intl\.NumberFormat\s*\(\s*["']pt-BR["']\s*,\s*\{[\s\S]*?currency/,
  /style:\s*["']currency["']/,
  /formatMoneyBR\s*\(/,
  /\bR\$\s*[•{]/,
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (name === "node_modules" || name === ".next") continue;
      walk(p, out);
    } else if (/\.(tsx?|jsx?)$/.test(name)) {
      out.push(p);
    }
  }
  return out;
}

function isAllowed(path: string): boolean {
  const rel = path.startsWith(REPO_ROOT)
    ? path.slice(REPO_ROOT.length + 1)
    : path;
  return ALLOWLIST_SUBSTRINGS.some((a) => rel.includes(a));
}

describe("formatadores soltos fora da allowlist", () => {
  it("não há Intl currency / formatMoneyBR / R$ hardcoded em UI", () => {
    const violations: string[] = [];
    for (const file of walk(SRC_ROOT)) {
      if (isAllowed(file)) continue;
      const src = readFileSync(file, "utf8");
      for (const pattern of PATTERNS) {
        if (pattern.test(src)) {
          violations.push(`${file.replace(REPO_ROOT + "/", "")} → ${pattern}`);
          break;
        }
      }
    }
    expect(violations).toEqual([]);
  });
});