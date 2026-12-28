import { describe, expect, it } from "vitest";
import { inlineCreateTitleError } from "@/lib/tasks/task-inline-create";

describe("inlineCreateTitleError", () => {
  it("rejeita título vazio", () => {
    expect(inlineCreateTitleError("")).toBe("Título obrigatório.");
    expect(inlineCreateTitleError("   ")).toBe("Título obrigatório.");
  });

  it("aceita título com conteúdo", () => {
    expect(inlineCreateTitleError("Deploy")).toBeNull();
  });
});