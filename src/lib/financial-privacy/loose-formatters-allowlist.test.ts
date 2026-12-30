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
  "src/lib/client-custom-fields/value.ts",
  "src/test/",
  "src/lib/mcp/",
  "src/lib/dev-fixtures/",
  ".test.ts",
  ".test.tsx",
];

/** Padrões ligados a valores monetários/percentuais renderizados — não progresso de vilão. */
const PATTERNS: Array<{ re: RegExp; label: string }> = [
  {
    re: /Intl\.NumberFormat\s*\(\s*["']pt-BR["']\s*,\s*\{[\s\S]*?currency/,
    label: "Intl currency",
  },
  { re: /style:\s*["']currency["']/, label: "style currency" },
  { re: /formatMoneyBR\s*\(/, label: "formatMoneyBR" },
  {
    re: /\.toLocaleString\s*\(\s*["']pt-BR["']\s*,\s*\{[\s\S]*?(currency|minimumFractionDigits|maximumFractionDigits)/,
    label: "toLocaleString monetário",
  },
  {
    re: /\$\{[^}]*\b(amount|mrr|money|price|valor|fee|cost|margin|discount|paid|net|tax|commission|tax_rate|taxRate|percent)[^}]*\}\s*%/i,
    label: "template % financeiro",
  },
  {
    re: /(value|amount|mrr|total|saldo|líquido|bruto|meta)[^.\n]{0,40}\$\{[^}]+\}[^.\n]{0,8}R\$|R\$\s*\$\{/i,
    label: "literal R$ com interpolação",
  },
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
  it("não há formatadores financeiros soltos na UI", () => {
    const violations: string[] = [];
    for (const file of walk(SRC_ROOT)) {
      if (isAllowed(file)) continue;
      const src = readFileSync(file, "utf8");
      for (const { re, label } of PATTERNS) {
        if (re.test(src)) {
          violations.push(`${file.replace(REPO_ROOT + "/", "")} → ${label}`);
          break;
        }
      }
    }
    expect(violations).toEqual([]);
  });
});