import { describe, expect, it, vi } from "vitest";
import {
  assigneeDisplayName,
  assigneeOptionsForClient,
  withCurrentAssignees,
} from "@/lib/utils/task-assignees";

const q = vi.hoisted(() => ({ selects: [] as string[], filters: [] as unknown[][] }));
vi.mock("@/lib/db/client", () => ({
  createServer: async () => ({
    from: (table: string) => {
      const result = table === "operations"
        ? { data: { client_id: "client-a" }, error: null }
        : { data: [
            { id: "i", name: "Ana", kind: "internal", client_id: null },
            { id: "e", name: "Bia", kind: "external", client_id: "client-a" },
          ], error: null };
      const chain = {
        select: (s: string) => { q.selects.push(`${table}:${s}`); return chain; },
        eq: (...a: unknown[]) => { q.filters.push(["eq", ...a]); return chain; },
        is: () => chain,
        or: (...a: unknown[]) => { q.filters.push(["or", ...a]); return chain; },
        order: () => chain,
        maybeSingle: async () => result,
        then: (resolve: (v: typeof result) => unknown) => Promise.resolve(result).then(resolve),
      };
      return chain;
    },
  }),
}));
vi.mock("@/lib/auth/server", () => ({ getProfile: async () => null }));

describe("responsáveis externos na UI", () => {
  it("rotula externo sem expor contato", () => {
    expect(assigneeDisplayName({ name: "Bia", kind: "external" })).toBe("Bia (externo)");
    expect(assigneeDisplayName({ name: "Ana", kind: "internal" })).toBe("Ana");
  });

  it("filtra externos pelo cliente da operação escolhida", () => {
    const options = [
      { id: "i", name: "Ana", kind: "internal" as const, clientId: null },
      { id: "a", name: "A", kind: "external" as const, clientId: "client-a" },
      { id: "b", name: "B", kind: "external" as const, clientId: "client-b" },
    ];
    expect(assigneeOptionsForClient(options, "client-a").map((o) => o.id)).toEqual(["i", "a"]);
    expect(assigneeOptionsForClient(options, null).map((o) => o.id)).toEqual(["i"]);
  });

  it("mantém responsáveis atuais selecionáveis para não removê-los ao salvar", () => {
    const options = [{ id: "i", name: "Ana", kind: "internal" as const, clientId: null }];
    const current = [{ id: "old", name: "Antigo", kind: "external" as const }];
    expect(withCurrentAssignees(options, current).map((o) => [o.id, o.name])).toEqual([
      ["i", "Ana"], ["old", "Antigo (externo)"],
    ]);
  });

  it("busca opções sem colunas de contato e escopadas ao cliente da operação", async () => {
    const { listTaskAssigneeOptions } = await import("@/lib/db/queries/persons");
    const options = await listTaskAssigneeOptions("0b000000-0000-4000-8000-000000000001");
    expect(options.map((o) => o.name)).toEqual(["Ana", "Bia (externo)"]);
    expect(q.selects.join(" ")).not.toMatch(/email|phone|contact/);
    expect(q.filters).toContainEqual(["or", "kind.eq.internal,and(kind.eq.external,client_id.eq.client-a)"]);
  });
});
