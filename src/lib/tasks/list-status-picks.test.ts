import { describe, expect, it } from "vitest";
import { listStatusPickOptions } from "@/lib/tasks/list-status-picks";
import { defaultTaskStatusCatalog } from "@/lib/tasks/task-status-catalog";

const catalog = defaultTaskStatusCatalog();

describe("listStatusPickOptions", () => {
  it("não oferece menu quando o ciclo rápido funciona", () => {
    expect(listStatusPickOptions("todo", catalog, "general")).toEqual([]);
  });

  it("oferece os demais status ativos em aguardando cliente ou bloqueada", () => {
    const keys = listStatusPickOptions("waiting_client", catalog, "general").map(
      (o) => o.key,
    );
    expect(keys).not.toContain("waiting_client");
    expect(keys).toContain("todo");
    expect(keys).toContain("doing");
  });

  it("design não ganha menu na lista", () => {
    expect(listStatusPickOptions("doing", catalog, "design")).toEqual([]);
  });
});