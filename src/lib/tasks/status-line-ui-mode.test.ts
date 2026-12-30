import { describe, expect, it } from "vitest";
import { defaultTaskStatusCatalog } from "@/lib/tasks/task-status-catalog";
import { statusLineShowsPickMenu } from "@/lib/tasks/status-line-ui-mode";

const catalog = defaultTaskStatusCatalog();

describe("statusLineShowsPickMenu — transições de UI após escolha", () => {
  it("bloqueada → A fazer: deixa o menu e passa a ciclo rápido", () => {
    expect(statusLineShowsPickMenu("blocked", catalog, "general")).toBe(true);
    expect(statusLineShowsPickMenu("todo", catalog, "general")).toBe(false);
  });

  it("bloqueada → aguardando cliente: permanece no menu de picks", () => {
    expect(statusLineShowsPickMenu("blocked", catalog, "general")).toBe(true);
    expect(statusLineShowsPickMenu("waiting_client", catalog, "general")).toBe(
      true,
    );
  });
});