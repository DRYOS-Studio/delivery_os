import { describe, expect, it } from "vitest";
import { nextCycleStatus } from "@/lib/tasks/status-cycle";
import { defaultTaskStatusCatalog } from "@/lib/tasks/task-status-catalog";

const catalog = defaultTaskStatusCatalog();

describe("ciclo rápido de status na lista", () => {
  it("tarefa geral mantém o ciclo de antes", () => {
    expect(nextCycleStatus("todo", catalog, "general")).toBe("doing");
    expect(nextCycleStatus("doing", catalog, "general")).toBe("done");
    expect(nextCycleStatus("done", catalog, "general")).toBe("todo");
    expect(nextCycleStatus("blocked", catalog, "general")).toBeNull();
    expect(nextCycleStatus("review", catalog, "general")).toBeNull();
    expect(nextCycleStatus("waiting_client", catalog, "general")).toBeNull();
  });
  it("tarefa de design nunca tenta concluir nem sair de revisão pela lista", () => {
    expect(nextCycleStatus("todo", catalog, "design")).toBe("doing");
    expect(nextCycleStatus("doing", catalog, "design")).toBeNull();
    expect(nextCycleStatus("review", catalog, "design")).toBeNull();
    expect(nextCycleStatus("done", catalog, "design")).toBe("todo");
    expect(nextCycleStatus("blocked", catalog, "design")).toBeNull();
  });
  it("sem tipo informado trata como geral", () => {
    expect(nextCycleStatus("doing", catalog)).toBe("done");
  });
});
