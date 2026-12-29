import { describe, expect, it } from "vitest";
import { isSameSection, sectionPathname } from "@/lib/navigation/section-path";
import { sectionTitleForHref } from "@/lib/navigation/section-titles";

describe("section navigation paths", () => {
  it("ignora query na comparação de seção", () => {
    expect(isSameSection("/clients?q=a", "/clients?q=b")).toBe(true);
    expect(isSameSection("/tasks", "/operations")).toBe(false);
    expect(sectionPathname("/admin/financeiro?secao=pagar")).toBe(
      "/admin/financeiro",
    );
  });
});

describe("sectionTitleForHref — permissões de rótulo", () => {
  it("membro não vê título de rota admin no skeleton", () => {
    expect(
      sectionTitleForHref("/admin/financeiro", { isAdmin: false }),
    ).toBe("Carregando");
    expect(
      sectionTitleForHref("/catalog/products", { isAdmin: false }),
    ).toBe("Carregando");
  });

  it("admin vê títulos do menu admin", () => {
    expect(
      sectionTitleForHref("/admin/financeiro", { isAdmin: true }),
    ).toBe("Financeiro");
  });

  it("partner não usa paleta admin — títulos de workspace ok para membro", () => {
    expect(sectionTitleForHref("/tasks", { isAdmin: false })).toBe("Tarefas");
    expect(sectionTitleForHref("/", { isAdmin: false })).toBe("Hoje");
  });
});