import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdminFinanceSectionNav } from "@/components/domain/AdminFinanceSectionNav";

describe("AdminFinanceSectionNav", () => {
  it("mostra exatamente as quatro seções", () => {
    const html = renderToStaticMarkup(
      createElement(AdminFinanceSectionNav, { activeSection: "visao" }),
    );
    expect(html).toContain("Visão geral");
    expect(html).toContain("Receber");
    expect(html).toContain("Pagar");
    expect(html).toContain("Configurações");
    expect(html).not.toContain("Contas a receber");
  });
});