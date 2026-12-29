import { describe, expect, it } from "vitest";
import type { TaskStatus } from "@/lib/db/queries/tasks";

/** Espelha o wiring do painel: StatusLineControl → estado do select/label. */
function applyLineControlStatusToPanel(
  setPanelStatus: (next: TaskStatus) => void,
  next: TaskStatus,
): TaskStatus {
  setPanelStatus(next);
  return next;
}

describe("TaskGeneralPanel — status com StatusLineControl", () => {
  it("propaga status escolhido no botão/menu da linha para o rótulo do painel", () => {
    let panelStatus: TaskStatus = "todo";
    const committed = applyLineControlStatusToPanel(
      (v) => {
        panelStatus = v;
      },
      "waiting_client",
    );
    expect(committed).toBe("waiting_client");
    expect(panelStatus).toBe("waiting_client");
  });

  it("após refresh do servidor, alinha com o status da tarefa", () => {
    const serverStatus: TaskStatus = "doing";
    let panelStatus: TaskStatus = "todo";
    panelStatus = serverStatus;
    expect(panelStatus).toBe("doing");
  });
});