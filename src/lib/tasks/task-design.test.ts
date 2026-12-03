import { describe, expect, it } from "vitest";
import { taskSchema } from "@/lib/validators/task";
const design = { title: "Peça de teste", status: "todo", task_kind: "design", design_briefing: "Briefing aprovado", design_copy: "Texto aprovado", design_format: "Carrossel", design_dimensions: "1080×1350", design_quantity: 3, design_reviewer_id: "22222222-2222-4222-8222-222222222222" };
describe("Geral/Design — criação tipada", () => {
  it("preserva criação antiga como general", () => {
    expect(taskSchema.parse({ title: "Tarefa antiga", status: "todo" })).toMatchObject({ task_kind: "general" });
  });
  it("persiste contrato completo de design", () => {
    expect(taskSchema.parse(design)).toMatchObject(design);
  });
  it.each(["design_briefing", "design_copy", "design_format", "design_dimensions", "design_quantity", "design_reviewer_id"])("rejeita design sem %s", field => {
    expect(taskSchema.safeParse({ ...design, [field]: "" }).success).toBe(false);
  });
  it("rejeita tipo desconhecido e quantidade inválida", () => {
    expect(taskSchema.safeParse({ ...design, task_kind: "fake" }).success).toBe(false);
    expect(taskSchema.safeParse({ ...design, design_quantity: 0 }).success).toBe(false);
  });
});
