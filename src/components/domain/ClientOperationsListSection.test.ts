import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ClientOperationsListSection } from "@/components/domain/ClientOperationsListSection";
import type { OperationCardData } from "@/lib/db/queries/operations";

const sampleOp = (overrides: Partial<OperationCardData> = {}): OperationCardData => ({
  id: "00000000-0000-4000-8000-000000000001",
  clientName: "Cliente exemplo",
  operationName: "Operação Core",
  catalogLineLabel: "Core",
  status: "em_operacao",
  firstFrente: null,
  teamSize: 0,
  ...overrides,
});

function renderSection(
  props: ComponentProps<typeof ClientOperationsListSection>,
): string {
  return renderToStaticMarkup(createElement(ClientOperationsListSection, props));
}

describe("ClientOperationsListSection", () => {
  it("lista operações com link e selo de status", () => {
    const html = renderSection({
      operations: [sampleOp({ operationName: "Entrega principal" })],
    });
    expect(html).toContain("Operações");
    expect(html).toContain('href="/operations/00000000-0000-4000-8000-000000000001"');
    expect(html).toContain("Entrega principal");
    expect(html).toContain("Em operação");
  });

  it("mostra Sem operação quando a lista está vazia e a carga teve sucesso", () => {
    const html = renderSection({ operations: [] });
    expect(html).toContain("Sem operação");
  });

  it("não mostra Sem operação quando a carga falhou", () => {
    const html = renderSection({ operations: [], loadFailed: true });
    expect(html).not.toContain("Sem operação");
    expect(html).toContain("Não foi possível carregar as operações");
  });
});