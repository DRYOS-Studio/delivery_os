import { describe, expect, it } from "vitest";
import {
  assigneeIdsAfterInlineSave,
  defaultInlineAssigneeIds,
  inlineCreateTitleError,
  mergeAssigneesAfterScopeChange,
} from "@/lib/tasks/task-inline-create";

describe("inlineCreateTitleError", () => {
  it("rejeita título vazio", () => {
    expect(inlineCreateTitleError("")).toBe("Título obrigatório.");
    expect(inlineCreateTitleError("   ")).toBe("Título obrigatório.");
  });

  it("aceita título com conteúdo", () => {
    expect(inlineCreateTitleError("Deploy")).toBeNull();
  });
});

describe("responsáveis no inline create", () => {
  const allowed = ["p-me", "p-peer"];
  const defaultId = "p-me";

  it("troca de operação mantém responsável ainda válido no novo cliente", () => {
    expect(
      mergeAssigneesAfterScopeChange(["p-peer"], allowed, defaultId),
    ).toEqual(["p-peer"]);
  });

  it("troca de operação reaplica padrão se nenhum responsável válido sobrar", () => {
    expect(
      mergeAssigneesAfterScopeChange(["p-outro"], allowed, defaultId),
    ).toEqual(["p-me"]);
  });

  it("após salvar, próxima tarefa mantém responsável padrão", () => {
    expect(assigneeIdsAfterInlineSave(allowed, defaultId)).toEqual(["p-me"]);
    expect(assigneeIdsAfterInlineSave(allowed, null)).toEqual([]);
    expect(defaultInlineAssigneeIds(allowed, "p-unknown")).toEqual([]);
  });
});