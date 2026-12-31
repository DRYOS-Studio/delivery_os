import { readdirSync } from "node:fs";
import { join, sep } from "node:path";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const createAdmin = vi.hoisted(() => vi.fn(() => ({})));
vi.mock("@/lib/db/client", () => ({ createAdmin, createServer: vi.fn() }));

import { config, proxy } from "@/proxy";

const ORIGIN = "https://app.example";
const passesProxy = (url: string) =>
  unstable_doesMiddlewareMatch({ config, url, nextConfig: {} });

const appFiles = readdirSync(join(process.cwd(), "src/app"), {
  recursive: true,
  encoding: "utf8",
});

/** Arquivo do App Router → URL, com um valor qualquer nos segmentos dinâmicos. */
function toUrl(file: string): string {
  const parts = file
    .split(sep)
    .slice(0, -1)
    .filter((s) => !/^\(.+\)$/.test(s))
    .map((s) => (s.startsWith("[") ? "x1" : s));
  return `/${parts.join("/")}`;
}

const pages = appFiles.filter((f) => /(^|[\\/])page\.tsx$/.test(f)).map(toUrl);
const routes = appFiles
  .filter((f) => /(^|[\\/])route\.ts$/.test(f))
  .map((file) => ({ file, url: toUrl(file) }));
const outside = routes.filter((r) => !passesProxy(r.url));

describe("matcher do proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:9");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "fake");
    vi.stubEnv("CRON_SECRET", "segredo-cron");
    vi.stubEnv("ASAAS_WEBHOOK_TOKEN", "segredo-asaas");
    vi.stubEnv("NTFY_INGEST_SECRET", "segredo-ntfy");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("deixa de fora as rotas com token próprio", () => {
    expect(outside.map((r) => r.url)).toEqual(
      expect.arrayContaining([
        "/api/mcp",
        "/api/cron/notifications",
        "/api/cron/task-webhooks",
        "/api/webhooks/asaas",
        "/api/integrations/ntfy",
      ]),
    );
  });

  it("não deixa mais nada de fora", () => {
    const allowed =
      /^\/api\/(mcp|cron\/[^/]+|webhooks\/[^/]+|integrations\/ntfy)$/;
    expect(outside.map((r) => r.url).filter((u) => !allowed.test(u))).toEqual([]);
    for (const url of [
      "/api/integrations/google-calendar/connect",
      "/api/integrations/google-calendar/callback",
      "/api/integrations/ntfy-outro",
      "/api/mcp-outro",
      "/api/me/role",
    ]) {
      expect(passesProxy(url), url).toBe(true);
    }
  });

  it.each(outside)("$url responde 401 sem token e sem tocar no banco", async ({ file, url }) => {
    const handlers = (await import(join(process.cwd(), "src/app", file))) as Record<
      string,
      unknown
    >;
    const methods = ["GET", "POST", "PUT", "PATCH", "DELETE"].filter(
      // GET /api/mcp só descreve o servidor e já era público.
      (m) => typeof handlers[m] === "function" && !(url === "/api/mcp" && m === "GET"),
    );
    expect(methods.length).toBeGreaterThan(0);
    for (const method of methods) {
      const handler = handlers[method] as (req: NextRequest) => Promise<Response>;
      const send = (headers: Record<string, string>) =>
        handler(
          new NextRequest(`${ORIGIN}${url}`, {
            method,
            headers,
            ...(method === "GET" ? {} : { body: "{}" }),
          }),
        );
      expect((await send({})).status, method).toBe(401);
      if (url !== "/api/mcp") {
        const wrong = await send({
          authorization: "Bearer errado",
          "asaas-access-token": "errado",
        });
        expect(wrong.status, method).toBe(401);
      }
    }
    expect(createAdmin).not.toHaveBeenCalled();
  });

  it("toda página passa pelo proxy", () => {
    expect(pages.length).toBeGreaterThan(50);
    expect(pages.filter((url) => !passesProxy(url))).toEqual([]);
  });

  it("sem sessão, toda página interna redireciona para o login", async () => {
    const open = /^\/(login|public|cadastro|dev-screenshots)(\/|$)/;
    const internal = pages.filter((url) => !open.test(url));
    expect(internal.length).toBeGreaterThan(50);
    for (const url of internal) {
      const res = await proxy(new NextRequest(`${ORIGIN}${url}`));
      expect(res.status, url).toBe(307);
      expect(new URL(res.headers.get("location")!).pathname, url).toBe("/login");
    }
  });
});
