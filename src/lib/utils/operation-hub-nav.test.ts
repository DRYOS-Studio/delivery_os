import { describe, expect, it } from "vitest";
import type { OperationHubPresence } from "@/lib/db/queries/operation-hub-presence";
import {
  buildOperationHubMoreMenu,
  buildOperationPrimaryTabs,
  operationHubMoreButtonActive,
} from "@/lib/utils/operation-hub-nav";

const opId = "33333333-3333-3333-3333-333333333333";

const basePresence = (): OperationHubPresence => ({
  anySlaIncident: { ok: true, hasRecords: false },
  publicLinks: { ok: true, hasRecords: false },
});

describe("buildOperationPrimaryTabs", () => {
  it("membro não vê Custos", () => {
    const tabs = buildOperationPrimaryTabs({
      isAdmin: false,
      showCosts: false,
      frentesCount: 1,
      eventosCount: 2,
    });
    expect(tabs.map((t) => t.key)).toEqual(["visao", "frentes", "eventos"]);
  });

  it("admin com custos vê aba Custos", () => {
    const tabs = buildOperationPrimaryTabs({
      isAdmin: true,
      showCosts: true,
      frentesCount: 1,
      eventosCount: 2,
      costsCount: 3,
    });
    expect(tabs.map((t) => t.key)).toContain("custos");
  });
});

describe("buildOperationHubMoreMenu — permissão membro", () => {
  it("erro de presença não exibe Custos (primária) nem Área / Interno sem acesso", () => {
    const presence = basePresence();
    presence.anySlaIncident = { ok: false };
    presence.publicLinks = { ok: false };

    const menu = buildOperationHubMoreMenu({
      operationId: opId,
      isAdmin: false,
      showAreaTab: false,
      activeTab: "visao",
      presence,
      attachmentsCount: 0,
      openIncidentsCount: 0,
      areaTasksCount: 0,
      briefingHas: false,
    });

    const labels = [...menu.modules, ...menu.add].map((i) => i.label);
    expect(labels).not.toContain("Área / Interno");
    expect(labels).not.toContain("Criar acesso público");
    expect(labels).toContain("SLA");
  });

  it("membro não vê atalho Criar acesso público quando vazio", () => {
    const menu = buildOperationHubMoreMenu({
      operationId: opId,
      isAdmin: false,
      showAreaTab: false,
      activeTab: "visao",
      presence: basePresence(),
      attachmentsCount: 0,
      openIncidentsCount: 0,
      areaTasksCount: 0,
      briefingHas: false,
    });
    const addLabels = menu.add.map((i) => i.label);
    expect(addLabels).not.toContain("Criar acesso público");
    expect(addLabels).toContain("Criar briefing");
    expect(addLabels).toContain("Adicionar anexo");
    expect(addLabels).toContain("Registrar incidente");
  });

  it("erro em links públicos não vaza atalho de criação para membro", () => {
    const presence = basePresence();
    presence.publicLinks = { ok: false };
    const menu = buildOperationHubMoreMenu({
      operationId: opId,
      isAdmin: false,
      showAreaTab: false,
      activeTab: "publico",
      presence,
      attachmentsCount: 0,
      openIncidentsCount: 0,
      areaTasksCount: 0,
      briefingHas: false,
    });
    const addLabels = menu.add.map((i) => i.label);
    expect(addLabels).not.toContain("Criar acesso público");
    expect(menu.modules.some((m) => m.key === "publico")).toBe(true);
  });
});

describe("operationHubMoreButtonActive", () => {
  it("tabs do Mais deixam o botão Mais ativo", () => {
    expect(operationHubMoreButtonActive("briefing")).toBe(true);
    expect(operationHubMoreButtonActive("frentes")).toBe(false);
  });
});