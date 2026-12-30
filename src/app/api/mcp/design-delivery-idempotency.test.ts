import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const f = vi.hoisted(() => ({ cache: new Map<string, unknown>(), rpc: vi.fn(), resolve: vi.fn() }));
vi.mock("@/lib/mcp/resolve-caller-jwt", () => ({ resolveMcpCallerJwt: f.resolve }));
vi.mock("@/lib/mcp/supabase-user-client", () => ({ createUserSupabase: () => ({ rpc: f.rpc }) }));
vi.mock("@/lib/mcp/idempotency", () => ({
  getCachedMcpResult: async (profile: string, tool: string, key: string) => f.cache.get(`${profile}:${tool}:${key}`) ?? null,
  setCachedMcpResult: async (profile: string, tool: string, key: string, value: unknown) => { f.cache.set(`${profile}:${tool}:${key}`, value); },
}));
import { POST } from "./route";
const id = "11111111-1111-4111-8111-111111111111";
function request() { return new NextRequest("http://localhost/api/mcp", { method: "POST", headers: { authorization: "Bearer local-fixture", "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "register_design_delivery_version", arguments: { task_id: id, delivery_description: "Arte descrita", idempotency_key: "same-delivery-001" } } }) }); }
describe("Design delivery uses actual MCP transport and generic cache", () => {
  beforeEach(() => { f.cache.clear(); vi.clearAllMocks(); f.resolve.mockResolvedValue({ ok: true, jwt: "local-fixture", ctx: { mcpAgent: true, profileId: id, tokenId: id, tokenName: null, scopes: ["read", "write"] } }); f.rpc.mockResolvedValue({ data: id, error: null }); });
  it("retry returns same version without a second registration", async () => {
    const first = await POST(request()), retry = await POST(request());
    expect(first.status).toBe(200); expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual(await first.json());
    expect(f.rpc).toHaveBeenCalledTimes(2);
    expect(f.rpc).toHaveBeenNthCalledWith(1, "set_task_webhook_actor_context", {
      p_mcp_token_id: id,
    });
    expect(f.rpc).toHaveBeenNthCalledWith(2, "register_design_delivery_version", {
      p_task_id: id,
      p_delivery_url: null,
      p_delivery_description: "Arte descrita",
      p_note: null,
    });
  });
  it("preserves database refusal message in JSON-RPC and does not cache denial", async () => {
    f.rpc.mockResolvedValue({ data: null, error: { message: "Sem permissão para enviar entrega nesta tarefa." } });
    const response = await POST(request());
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { message: "Sem permissão para enviar entrega nesta tarefa." } });
    expect(f.cache.size).toBe(0);
  });
  it("read scope cannot register delivery and never reaches database", async () => {
    f.resolve.mockResolvedValue({ ok: true, jwt: "local-fixture", ctx: { mcpAgent: true, profileId: id, scopes: ["read"] } });
    expect((await POST(request())).status).toBe(400);
    expect(f.rpc).not.toHaveBeenCalled();
  });
});
