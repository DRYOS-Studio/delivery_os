import { describe, expect, it } from "vitest";
import { defaultTaskStatusCatalog } from "@/lib/tasks/task-status-catalog";
import { statusLineShowsPickMenu } from "@/lib/tasks/status-line-ui-mode";
import { displayStatusFromProp } from "@/lib/tasks/status-line-display-sync";

describe("displayStatusFromProp", () => {
  it("só reflete a prop do servidor (sem reverter ao fim de pending)", () => {
    expect(displayStatusFromProp("todo")).toBe("todo");
    const optimistic = "blocked";
    const serverStillOld = "waiting_client";
    expect(displayStatusFromProp(serverStillOld)).toBe(serverStillOld);
    expect(optimistic).not.toBe(displayStatusFromProp(serverStillOld));
  });
});

describe("transição de UI após escolha sem flicker de status", () => {
  const catalog = defaultTaskStatusCatalog();

  it("otimista em todo mantém modo ciclo até a prop atualizar", () => {
    const optimistic = "todo";
    expect(statusLineShowsPickMenu(optimistic, catalog)).toBe(false);
    expect(statusLineShowsPickMenu("waiting_client", catalog)).toBe(true);
  });
});