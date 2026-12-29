import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PUBLIC_PATH_PREFIXES } from "@/lib/auth/public-paths";

const ROOT = path.resolve(import.meta.dirname, "../../..");

const ACTION_GUARD_RE =
  /requireUserAction|requireAdminAction|requireInternalUserAction|getUser\(\)|getProfile\(\)|requireUser\(|requireProfile\(|requireAdmin\(|requirePartner\(|requireInternalUser\(|supabase\.auth\.getUser|auth\.getUser/;

const PUBLIC_ACTION_EXPORTS = new Set([
  "signInWithPasswordAction",
  "signOutAction",
  "submitClientRegistrationAction",
]);

const ROUTE_AUTH_RE =
  /requireUser\(|requireProfile\(|requireAdmin\(|requirePartner\(|requireInternalUser\(|getUser\(\)|getProfile\(|supabase\.auth\.getUser|auth\.getUser|requireUserAction|isAuthorized|verifyNtfy|CRON_SECRET|resolveMcpCallerJwt|createAdmin\(/;

function walk(dir: string, match: (p: string) => boolean): string[] {
  const out: string[] = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(p, match));
    else if (match(p)) out.push(p);
  }
  return out;
}

function rel(p: string): string {
  return path.relative(ROOT, p).replaceAll("\\", "/");
}

function exportedServerActions(src: string): string[] {
  const names: string[] = [];
  const re = /export async function (\w+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m[1]) names.push(m[1]);
  }
  return names;
}

function functionHasGuard(src: string, exportIndex: number): boolean {
  const slice = src.slice(exportIndex, exportIndex + 6000);
  return ACTION_GUARD_RE.test(slice);
}

function routeIsPublicByProxy(routeFile: string): boolean {
  const routePath = routeFile
    .replace(/^.*\/src\/app/, "")
    .replace(/\/route\.ts$/, "")
    .replace(/\/\([^)]+\)/g, "");
  if (routePath.startsWith("/public/")) return true;
  return PUBLIC_PATH_PREFIXES.some(
    (p) => routePath === p || routePath.startsWith(`${p}/`),
  );
}

describe("auth entry guard audit", () => {
  it("toda server action exportada (exceto login/cadastro) declara guard de sessão", () => {
    const actionDir = path.join(ROOT, "src/lib/actions");
    const missing: string[] = [];

    for (const file of walk(actionDir, (p) =>
      p.endsWith(".ts") && !p.endsWith(".test.ts"),
    )) {
      const src = fs.readFileSync(file, "utf8");
      if (!src.includes("use server")) continue;

      const exportRe = /export async function (\w+)/g;
      let m: RegExpExecArray | null;
      while ((m = exportRe.exec(src))) {
        const name = m[1];
        if (!name || PUBLIC_ACTION_EXPORTS.has(name)) continue;
        if (!functionHasGuard(src, m.index)) {
          missing.push(`${rel(file)}:${name}`);
        }
      }
    }

    expect(missing, `actions sem guard: ${missing.join(", ")}`).toEqual([]);
  });

  it("todo route handler atrás do proxy tem guard próprio ou delega a action com guard", () => {
    const appDir = path.join(ROOT, "src/app");
    const routeFiles = walk(appDir, (p) => p.endsWith("/route.ts"));
    const missing: string[] = [];

    for (const file of routeFiles) {
      if (routeIsPublicByProxy(file)) continue;

      const src = fs.readFileSync(file, "utf8");
      if (ROUTE_AUTH_RE.test(src)) continue;

      const actionCalls = [
        ...src.matchAll(/await\s+(\w+Action)\s*\(/g),
      ]
        .map((x) => x[1])
        .filter((n): n is string => Boolean(n));

      if (actionCalls.length === 0) {
        missing.push(rel(file));
        continue;
      }

      const unguarded = actionCalls.filter((actionName) => {
        const importRe = new RegExp(
          `import\\s*\\{[^}]*\\b${actionName}\\b[^}]*\\}\\s*from\\s*["']([^"']+)["']`,
        );
        const imp = importRe.exec(src);
        const importPath = imp?.[1];
        if (!importPath) return true;
        const actionPath = importPath.startsWith("@/")
          ? path.join(ROOT, "src", importPath.slice(2))
          : path.join(path.dirname(file), importPath);
        const actionFile = actionPath.endsWith(".ts")
          ? actionPath
          : `${actionPath}.ts`;
        if (!fs.existsSync(actionFile)) return true;
        const actionSrc = fs.readFileSync(actionFile, "utf8");
        const idx = actionSrc.indexOf(`export async function ${actionName}`);
        if (idx < 0) return true;
        return !functionHasGuard(actionSrc, idx);
      });

      if (unguarded.length > 0) missing.push(`${rel(file)} -> ${unguarded.join(",")}`);
    }

    expect(missing, `routes sem guard: ${missing.join(", ")}`).toEqual([]);
  });

  it("páginas (app) sem import de auth/server não usam createAdmin na árvore importada", () => {
    const appDir = path.join(ROOT, "src/app/(app)");
    const pages = walk(appDir, (p) =>
      (p.endsWith("/page.tsx") || p.endsWith("/layout.tsx")) &&
      !fs.readFileSync(p, "utf8").includes("@/lib/auth/server"),
    );

    const offenders: string[] = [];
    for (const page of pages) {
      const src = fs.readFileSync(page, "utf8");
      if (/createAdmin|createServiceRole/.test(src)) {
        offenders.push(rel(page));
      }
    }

    expect(
      offenders,
      `páginas sem guard no segmento que usam service role: ${offenders.join(", ")}`,
    ).toEqual([]);
  });
});