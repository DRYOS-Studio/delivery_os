import { describe, expect, it } from "vitest";
import { nextCycleStatus } from "@/lib/tasks/status-cycle";

describe("ciclo rápido de status na lista", () => {
  it("tarefa geral mantém o ciclo de antes", () => {
    expect(nextCycleStatus("todo", "general")).toBe("doing");
    expect(nextCycleStatus("doing", "general")).toBe("done");
    expect(nextCycleStatus("done", "general")).toBe("todo");
    expect(nextCycleStatus("blocked", "general")).toBeNull();
    expect(nextCycleStatus("review", "general")).toBeNull();
  });
  it("tarefa de design nunca tenta concluir nem sair de revisão pela lista", () => {
    expect(nextCycleStatus("todo", "design")).toBe("doing");
    expect(nextCycleStatus("doing", "design")).toBeNull();
    expect(nextCycleStatus("review", "design")).toBeNull();
    expect(nextCycleStatus("done", "design")).toBe("todo");
    expect(nextCycleStatus("blocked", "design")).toBeNull();
  });
  it("sem tipo informado trata como geral", () => {
    expect(nextCycleStatus("doing")).toBe("done");
  });
});
