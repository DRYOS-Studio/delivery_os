import { describe, expect, it, vi } from "vitest";
import {
  buildPublicResumoDto,
  collectForbiddenKeys,
  mapPublicIncident,
  type PublicWaitingClientTask,
} from "@/lib/db/queries/public-portal-dto";
import type { ReportContext } from "@/lib/db/queries/public-report";
import {
  loadPublicPortalData,
  type PublicPortalQueryDeps,
} from "@/lib/public-portal/load-public-portal-data";
import type { PublicOperationView } from "@/lib/db/queries/public";
import {
  buildVisiblePublicTabs,
  resolvePublicTab,
} from "@/lib/public-portal/public-tabs";
import { getCurrentPeriod } from "@/lib/utils/period";

const baseOp: PublicOperationView = {
  id: "op-1",
  name: "Operação Teste",
  clientName: "Cliente A",
  catalogLineLabel: "Core",
  status: "em_operacao" as const,
  responseHours: null,
  resolutionHours: null,
  frentes: [
    {
      id: "f-1",
      name: "Frente 1",
      cycleType: "c" as const,
      domain: "infra" as const,
      phase: "execucao" as const,
      actionableStatus: "Aguardando aprovação do cliente desde segunda",
      actionableStatusSince: "2026-01-01T12:00:00Z",
    },
  ],
};

function makeDeps(
  overrides: Partial<PublicPortalQueryDeps> = {},
): PublicPortalQueryDeps {
  return {
    getOperationPublicView: vi.fn(async () => baseOp),
    fetchPublicTabPresence: vi.fn(async () => ({
      frentes: false,
      eventos: false,
      anexos: false,
      sla: false,
    })),
    getReportContext: vi.fn(async () => minimalReport()),
    listPublicWaitingClientTasks: vi.fn(async () => []),
    listPublicMeetings: vi.fn(async () => []),
    listPublicDecisions: vi.fn(async () => []),
    listPublicAttachments: vi.fn(async () => []),
    listPublicIncidents: vi.fn(async () => []),
    ...overrides,
  };
}

function minimalReport(): ReportContext {
  const period = getCurrentPeriod();
  return {
    period,
    heroData: {
      monthLabel: period.monthLabel,
      monthIndex: 1,
      activeVillainsCount: 0,
      topVillain: null,
      qwCountCurrent: 0,
      qwCountDelta: null,
      prevMonthLabel: period.prevMonthLabel,
    },
    villains: [],
    narrativesByVillainId: {},
    quickWins: [],
    quickWinsHeaderMeta: "",
    nextMoves: [],
    team: [],
  };
}

describe("abas do portal público", () => {
  it("oculta abas vazias e esconde faixa quando só o Resumo", () => {
    const tabs = buildVisiblePublicTabs({
      frentes: false,
      eventos: false,
      anexos: false,
      sla: false,
    });
    expect(tabs).toEqual([{ key: "visao", label: "Resumo" }]);
  });

  it("?tab= inválida ou oculta cai no Resumo", () => {
    const presence = {
      frentes: true,
      eventos: false,
      anexos: false,
      sla: false,
    };
    expect(resolvePublicTab("eventos", presence)).toBe("visao");
    expect(resolvePublicTab("xyz", presence)).toBe("visao");
    expect(resolvePublicTab("frentes", presence)).toBe("frentes");
  });
});

describe("carregamento por aba", () => {
  it("Resumo não chama listas das outras abas", async () => {
    const deps = makeDeps();
    await loadPublicPortalData("op-1", undefined, getCurrentPeriod(), deps);
    expect(deps.listPublicMeetings).not.toHaveBeenCalled();
    expect(deps.listPublicDecisions).not.toHaveBeenCalled();
    expect(deps.listPublicAttachments).not.toHaveBeenCalled();
    expect(deps.listPublicIncidents).not.toHaveBeenCalled();
    expect(deps.getReportContext).toHaveBeenCalled();
    expect(deps.listPublicWaitingClientTasks).toHaveBeenCalled();
  });

  it("Andamento não chama getReportContext", async () => {
    const deps = makeDeps({
      fetchPublicTabPresence: vi.fn(async () => ({
        frentes: true,
        eventos: false,
        anexos: false,
        sla: false,
      })),
    });
    await loadPublicPortalData("op-1", "frentes", getCurrentPeriod(), deps);
    expect(deps.getReportContext).not.toHaveBeenCalled();
    expect(deps.getOperationPublicView).toHaveBeenCalled();
  });

  it("Reuniões e decisões chamam só suas queries", async () => {
    const deps = makeDeps({
      fetchPublicTabPresence: vi.fn(async () => ({
        frentes: false,
        eventos: true,
        anexos: false,
        sla: false,
      })),
    });
    await loadPublicPortalData("op-1", "eventos", getCurrentPeriod(), deps);
    expect(deps.listPublicMeetings).toHaveBeenCalled();
    expect(deps.listPublicDecisions).toHaveBeenCalled();
    expect(deps.getReportContext).not.toHaveBeenCalled();
    expect(deps.listPublicAttachments).not.toHaveBeenCalled();
  });
});

describe("DTO público allowlist", () => {
  it("não expõe campos proibidos no Resumo", () => {
    const waiting: PublicWaitingClientTask[] = [
      { id: "t1", title: "Aprovar wireframe", dueDate: "2026-01-10" },
    ];
    const dto = buildPublicResumoDto(minimalReport(), waiting, [
      {
        id: "f-1",
        name: "Frente",
        phaseLabel: "Execução",
        actionableStatus: "Ok",
        actionableStatusSince: "2026-01-01",
      },
    ]);
    const forbidden = collectForbiddenKeys(dto);
    expect(forbidden.size).toBe(0);
  });

  it("incidente público não carrega metadados internos", () => {
    const mapped = mapPublicIncident({
      id: "i1",
      title: "Queda",
      description: null,
      severity: "low",
      status: "open",
      openedAt: "2026-01-01",
      respondedAt: null,
      resolvedAt: null,
      problemOrigin: "client",
    });
    const forbidden = collectForbiddenKeys(mapped);
    expect(forbidden.size).toBe(0);
    expect(Object.keys(mapped).sort()).toEqual(
      [
        "description",
        "id",
        "openedAt",
        "problemOrigin",
        "resolvedAt",
        "respondedAt",
        "severity",
        "status",
        "title",
      ].sort(),
    );
  });
});