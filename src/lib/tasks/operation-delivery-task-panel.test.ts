import { describe, expect, it } from "vitest";
import {
  isOperationDeliveryTaskForPanel,
  operationOpenTasksListHref,
} from "@/lib/tasks/operation-delivery-task-panel";

const opId = "aa000000-0000-4000-8000-000000000001";
const clientId = "cc000000-0000-4000-8000-000000000002";

describe("operation-delivery-task-panel", () => {
  it("links para /tasks incluem assignee=all", () => {
    const href = operationOpenTasksListHref(opId, clientId);
    expect(href).toContain("assignee=all");
    expect(href).toContain(`operation_id=${opId}`);
    expect(href).toContain(`client_id=${clientId}`);
  });

  it("painel só para tarefa da operação e não de área", () => {
    expect(
      isOperationDeliveryTaskForPanel(
        { operationId: opId, areaId: null },
        opId,
      ),
    ).toBe(true);
    expect(
      isOperationDeliveryTaskForPanel(
        { operationId: opId, areaId: "area-1" },
        opId,
      ),
    ).toBe(false);
    expect(
      isOperationDeliveryTaskForPanel(
        { operationId: "other-op", areaId: null },
        opId,
      ),
    ).toBe(false);
  });

  it("subtarefa herda operação e conta como entrega quando areaId é null", () => {
    expect(
      isOperationDeliveryTaskForPanel(
        { operationId: opId, areaId: null },
        opId,
      ),
    ).toBe(true);
  });
});