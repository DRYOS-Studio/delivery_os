import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inspect } from "node:util";
import { NextRequest } from "next/server";

// Regra (C11-log): no catch inesperado de tools/call a rota emite UM evento interno fixo
// ("mcp.tool.unhandled_exception") com campos só de catálogo fixo: tool (nome do catálogo ou
// "unknown") e kind ("error" | "non_error"). Nada externo vai ao console. A resposta pública
// continua idêntica à do C11.

const state = vi.hoisted(() => ({ dispatch: null as unknown, setCached: null as unknown }));

vi.mock("@/lib/mcp/idempotency", () => {
  const setCachedMcpResult = vi.fn(async () => undefined);
  state.setCached = setCachedMcpResult;
  return { getCachedMcpResult: vi.fn(async () => null), setCachedMcpResult };
});
vi.mock("@/lib/mcp/resolve-caller-jwt", () => ({
  resolveMcpCallerJwt: vi.fn(async () => ({
    ok: true,
    jwt: "jwt-falso",
    ctx: { mcpAgent: true, profileId: "p-1", scopes: ["read", "write"], tokenId: "t", tokenName: null },
  })),
}));
vi.mock("@/lib/mcp/supabase-user-client", () => ({ createUserSupabase: () => ({}) }));
vi.mock("@/lib/mcp/tools/dispatch", () => {
  const dispatchMcpTool = vi.fn();
  state.dispatch = dispatchMcpTool;
  return { dispatchMcpTool };
});

import { POST } from "@/app/api/mcp/route";
import { MCP_TOOL_DEFINITIONS } from "@/lib/mcp/tools/registry";

const EVENT = "mcp.tool.unhandled_exception";
const PUBLIC_MSG = "Erro interno ao executar ferramenta.";
const RPC_ID = "MARCA_ID_JSONRPC";

const MARKERS = [
  RPC_ID, "MARCA_TOOL_EXTERNO", "MARCA_ARG", "MARCA_HEADER", "MARCA_ERR_NOME", "MARCA_ERR_MSG",
  "MARCA_ERR_CODE", "MARCA_ERR_CAUSE", "MARCA_ERR_STACK", "MARCA_ERR_DETAIL", "cliente@exemplo.com",
  "jwt-falso", "40P01",
];

const dispatch = () => state.dispatch as ReturnType<typeof vi.fn>;
const setCached = () => state.setCached as ReturnType<typeof vi.fn>;

const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug", "trace"] as const;
type Spies = Record<(typeof CONSOLE_METHODS)[number], ReturnType<typeof vi.spyOn>> & {
  out: ReturnType<typeof vi.spyOn>;
  err: ReturnType<typeof vi.spyOn>;
};
let spies: Spies;

beforeEach(() => {
  dispatch().mockReset();
  setCached().mockClear();
  const s: Record<string, unknown> = {};
  for (const m of CONSOLE_METHODS) s[m] = vi.spyOn(console, m).mockImplementation(() => undefined);
  s.out = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  s.err = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  spies = s as Spies;
});
afterEach(() => vi.restoreAllMocks());

function everythingLogged(): string {
  const calls: unknown[] = [];
  for (const m of CONSOLE_METHODS) calls.push(...spies[m].mock.calls);
  calls.push(...spies.out.mock.calls, ...spies.err.mock.calls);
  return inspect(calls, { depth: 12, showHidden: true });
}

function call(name: unknown, extra: Record<string, unknown> = {}) {
  const req = new NextRequest("http://localhost/api/mcp", {
    method: "POST",
    headers: { authorization: "Bearer token-falso", "content-type": "application/json", "x-marca": "MARCA_HEADER" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: RPC_ID,
      method: "tools/call",
      params: { name, arguments: { segredo: "MARCA_ARG", ...extra } },
    }),
  });
  return POST(req);
}

function hostileError() {
  class MARCA_ERR_NOME extends Error {
    code = "MARCA_ERR_CODE";
    detail = "MARCA_ERR_DETAIL";
  }
  const e = new MARCA_ERR_NOME("MARCA_ERR_MSG cliente@exemplo.com 40P01", { cause: new Error("MARCA_ERR_CAUSE") });
  e.name = "MARCA_ERR_NOME";
  e.stack = "MARCA_ERR_NOME: MARCA_ERR_MSG\n    at MARCA_ERR_STACK (x.ts:1:1)";
  return e;
}

async function expectPublicUnchanged(res: Response) {
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({
    jsonrpc: "2.0",
    id: RPC_ID, // eco do id no protocolo (resposta), não no log
    error: { code: -32603, message: PUBLIC_MSG },
  });
}

function expectOnlyFixedEvent(tool: string, kind: string) {
  for (const m of ["log", "info", "warn", "debug", "trace"] as const) expect(spies[m]).not.toHaveBeenCalled();
  expect(spies.out).not.toHaveBeenCalled();
  expect(spies.err).not.toHaveBeenCalled();
  expect(spies.error).toHaveBeenCalledTimes(1);
  expect(spies.error.mock.calls[0]).toEqual([EVENT, { tool, kind }]);
  expect(Object.keys((spies.error.mock.calls[0] as unknown[])[1] as object).sort()).toEqual(["kind", "tool"]);
  const all = everythingLogged();
  for (const m of MARKERS) expect(all).not.toContain(m);
}

describe("catch inesperado de tools/call — evento interno fixo", () => {
  it("erro hostil em ferramenta do catálogo: 1 evento fixo {tool, kind}, nada externo, resposta pública do C11", async () => {
    dispatch().mockRejectedValue(hostileError());
    const res = await call("update_task");
    await expectPublicUnchanged(res);
    expectOnlyFixedEvent("update_task", "error");
    expect(dispatch()).toHaveBeenCalledTimes(1); // sem retry
    expect(setCached()).not.toHaveBeenCalled();
  });

  it("classe vem de tipo fixo, nunca de error.name (subclasse com nome hostil → 'error')", async () => {
    dispatch().mockRejectedValue(hostileError());
    await call("update_task");
    expect(((spies.error.mock.calls[0] as unknown[])[1] as { kind: string }).kind).toBe("error");
  });

  const catalog = [...new Set(MCP_TOOL_DEFINITIONS.map((t) => t.name))];
  it("catálogo não vazio", () => expect(catalog.length).toBeGreaterThan(0));
  it.each(catalog)("ferramenta do catálogo %s → tool = nome do catálogo", async (name) => {
    dispatch().mockRejectedValue(hostileError());
    const res = await call(name);
    await expectPublicUnchanged(res);
    expectOnlyFixedEvent(name, "error");
  });

  it.each([
    ["nome externo desconhecido", "MARCA_TOOL_EXTERNO"],
    ["nome com prototype", "__proto__"],
    ["nome com constructor", "constructor"],
    ["nome numérico", 123],
    ["nome objeto", { toString: () => "MARCA_TOOL_EXTERNO" }],
  ])("ferramenta fora do catálogo (%s) → tool 'unknown'", async (_l, name) => {
    dispatch().mockRejectedValue(hostileError());
    const res = await call(name);
    await expectPublicUnchanged(res);
    expectOnlyFixedEvent("unknown", "error");
  });

  it.each([
    ["string", "MARCA_ERR_MSG cliente@exemplo.com"],
    ["objeto com name/message/code", { name: "MARCA_ERR_NOME", message: "MARCA_ERR_MSG", code: "MARCA_ERR_CODE" }],
    ["null", null],
    ["undefined", undefined],
  ])("valor lançado não-Error (%s) → kind 'non_error', sem vazar", async (_l, thrown) => {
    dispatch().mockRejectedValue(thrown);
    const res = await call("update_task");
    await expectPublicUnchanged(res);
    expectOnlyFixedEvent("update_task", "non_error");
  });

  it("código do erro (40P01 e outros) não entra no evento: campos só tool e kind", async () => {
    dispatch().mockRejectedValue(Object.assign(new Error("x"), { code: "40P01" }));
    await call("update_task");
    expect(spies.error.mock.calls[0]).toEqual([EVENT, { tool: "update_task", kind: "error" }]);
  });

  it("erro de negócio (ok:false) e sucesso não geram log algum", async () => {
    dispatch().mockResolvedValueOnce({ ok: false, error: "regra de negócio" });
    const r1 = await call("update_task");
    expect(r1.status).toBe(400);
    dispatch().mockResolvedValueOnce({ ok: true, id: "x" });
    const r2 = await call("update_task");
    expect(r2.status).toBe(200);
    for (const m of CONSOLE_METHODS) expect(spies[m]).not.toHaveBeenCalled();
    expect(spies.out).not.toHaveBeenCalled();
    expect(spies.err).not.toHaveBeenCalled();
  });

  it("controle positivo do espião: console.error é capturado", () => {
    console.error("sonda");
    expect(spies.error).toHaveBeenCalledWith("sonda");
    expect(everythingLogged()).toContain("sonda");
  });
});
