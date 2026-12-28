import { beforeEach, describe, expect, it, vi } from "vitest";
import { escapePostgrestIlike } from "@/lib/utils/postgrest-filter-escape";

const mocks = vi.hoisted(() => {
  const createServer = vi.fn();
  const createAdmin = vi.fn();
  const getProfile = vi.fn();
  const searchCommandPaletteEntities = vi.fn();
  return {
    createServer,
    createAdmin,
    getProfile,
    searchCommandPaletteEntities,
  };
});

vi.mock("@/lib/db/client", () => ({
  createServer: mocks.createServer,
  createAdmin: mocks.createAdmin,
}));

vi.mock("@/lib/auth/server", () => ({
  getProfile: mocks.getProfile,
}));

vi.mock("@/lib/db/queries/command-search", () => ({
  searchCommandPaletteEntities: mocks.searchCommandPaletteEntities,
  COMMAND_SEARCH_GROUP_LIMIT: 5,
}));

import { commandSearchAction } from "@/lib/actions/command-search";
import { navCommandsForRole } from "@/lib/command/nav-commands";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.searchCommandPaletteEntities.mockResolvedValue({
    clients: [],
    operations: [],
    tasks: [],
  });
});

describe("commandSearchAction", () => {
  it("recusa sessão ausente", async () => {
    mocks.getProfile.mockResolvedValue(null);
    const res = await commandSearchAction("acme");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("unauthenticated");
    expect(mocks.searchCommandPaletteEntities).not.toHaveBeenCalled();
  });

  it("recusa partner sem resultados", async () => {
    mocks.getProfile.mockResolvedValue({
      user: { id: "u1" },
      role: "partner",
      personId: null,
    });
    const res = await commandSearchAction("acme");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("forbidden");
    expect(mocks.searchCommandPaletteEntities).not.toHaveBeenCalled();
  });

  it("member não recebe rotas admin no grupo Ir para", async () => {
    mocks.getProfile.mockResolvedValue({
      user: { id: "u1" },
      role: "member",
      personId: "p1",
    });
    const res = await commandSearchAction("admin");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(
        res.data.nav.every((n) => !n.href.startsWith("/admin")),
      ).toBe(true);
      expect(
        res.data.nav.every((n) => !n.href.startsWith("/catalog")),
      ).toBe(true);
    }
  });

  it("admin pode receber rotas admin na busca Ir para", async () => {
    mocks.getProfile.mockResolvedValue({
      user: { id: "u1" },
      role: "admin",
      personId: null,
    });
    const navAll = navCommandsForRole("admin");
    expect(navAll.some((n) => n.href.startsWith("/admin"))).toBe(true);
    const res = await commandSearchAction("financeiro");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.nav.some((n) => n.href.includes("financeiro"))).toBe(
        true,
      );
    }
  });

  it("delega busca a searchCommandPaletteEntities (RLS na query)", async () => {
    mocks.getProfile.mockResolvedValue({
      user: { id: "u1" },
      role: "member",
      personId: null,
    });
    await commandSearchAction("test");
    expect(mocks.createAdmin).not.toHaveBeenCalled();
    expect(mocks.searchCommandPaletteEntities).toHaveBeenCalledWith("test");
  });

  it("nav filtrada tem no máximo 5 itens", async () => {
    mocks.getProfile.mockResolvedValue({
      user: { id: "u1" },
      role: "admin",
      personId: null,
    });
    const res = await commandSearchAction("a");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.nav.length).toBeLessThanOrEqual(5);
  });
});

describe("escapePostgrestIlike", () => {
  it("escapa curingas e metacaracteres de filtro .or()", () => {
    expect(escapePostgrestIlike("100%")).toBe("100\\%");
    expect(escapePostgrestIlike("a_b")).toBe("a\\_b");
    expect(escapePostgrestIlike("x,y")).toBe("x\\,y");
    expect(escapePostgrestIlike("(test)")).toBe("\\(test\\)");
  });
});