import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => {
  const createServer = vi.fn();
  const createAdmin = vi.fn();
  return { createServer, createAdmin, chain: vi.fn() };
});

vi.mock("@/lib/db/client", () => ({
  createServer: mocks.createServer,
  createAdmin: mocks.createAdmin,
}));

vi.mock("@/lib/db/queries/task-statuses", () => ({
  getTaskStatusCatalog: async () => [
    { key: "todo", label: "A fazer", semanticCategory: "open" as const },
    { key: "done", label: "Feito", semanticCategory: "done" as const },
  ],
}));

import {
  COMMAND_SEARCH_GROUP_LIMIT,
  searchCommandPaletteEntities,
} from "@/lib/db/queries/command-search";

function makeChain(result: { data: unknown[]; error: null }) {
  const chain = {
    select: () => chain,
    is: () => chain,
    or: () => chain,
    ilike: () => chain,
    in: () => chain,
    order: () => chain,
    limit: (n: number) => {
      expect(n).toBe(COMMAND_SEARCH_GROUP_LIMIT);
      return chain;
    },
    then: (resolve: (v: typeof result) => unknown) =>
      Promise.resolve(result).then(resolve),
  };
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createServer.mockResolvedValue({
    from: () => makeChain({ data: [], error: null }),
  });
});

describe("searchCommandPaletteEntities", () => {
  it("usa createServer e nunca createAdmin", async () => {
    await searchCommandPaletteEntities("acme");
    expect(mocks.createServer).toHaveBeenCalled();
    expect(mocks.createAdmin).not.toHaveBeenCalled();
  });

});