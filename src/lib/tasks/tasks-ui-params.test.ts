import { describe, expect, it } from "vitest";
import {
  countAdvancedTaskFilters,
  parseTasksUiFlags,
} from "@/lib/tasks/tasks-ui-params";

describe("tasks-ui-params", () => {
  it("interpreta flags de UI na URL", () => {
    expect(parseTasksUiFlags({})).toEqual({
      expandWaitingClient: false,
      expandAdvancedFilters: false,
    });
    expect(parseTasksUiFlags({ waiting: "open", filters: "open" })).toEqual({
      expandWaitingClient: true,
      expandAdvancedFilters: true,
    });
  });

  it("conta filtros avançados ativos", () => {
    expect(
      countAdvancedTaskFilters(
        { clientId: "c", operationId: "o" },
        ["sem_prazo"],
      ),
    ).toBe(3);
  });
});