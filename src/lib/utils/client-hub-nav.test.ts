import { describe, expect, it } from "vitest";
import type { ClientHubPresence } from "@/lib/db/queries/client-hub-presence";
import {
  buildClientHubMoreMenu,
  clientHubActiveTabFromPathname,
  clientHubMoreButtonActive,
  clientHubPrimaryTabs,
} from "@/lib/utils/client-hub-nav";

const emptyPresence = (): ClientHubPresence => ({
  credentials: { ok: true, hasRecords: false },
  externalPersons: { ok: true, hasRecords: false },
  tooling: { ok: true, hasRecords: false },
  cac: { ok: true, hasRecords: false },
  diagnostic: { ok: true, hasRecords: false },
});

const clientId = "11111111-1111-1111-1111-111111111111";

describe("clientHubPrimaryTabs", () => {
  it("admin vê contratos e cobranças nas primárias", () => {
    const keys = clientHubPrimaryTabs(true).map((t) => t.key);
    expect(keys).toEqual([
      "visao",
      "tarefas",
      "operacoes",
      "contratos",
      "cobrancas",
    ]);
  });

  it("membro não vê contratos nem cobranças", () => {
    const keys = clientHubPrimaryTabs(false).map((t) => t.key);
    expect(keys).toEqual(["visao", "tarefas", "operacoes"]);
  });
});

describe("clientHubActiveTabFromPathname", () => {
  it("marca Mais ativo em rotas de diagnóstico", () => {
    expect(
      clientHubActiveTabFromPathname(
        clientId,
        `/clients/${clientId}/diagnostic`,
      ),
    ).toBe("diagnostico");
    expect(
      clientHubActiveTabFromPathname(
        clientId,
        `/clients/${clientId}/diagnostic/new`,
      ),
    ).toBe("diagnostico");
    expect(
      clientHubActiveTabFromPathname(
        clientId,
        `/clients/${clientId}/diagnostic/edit`,
      ),
    ).toBe("diagnostico");
    expect(
      clientHubActiveTabFromPathname(
        clientId,
        `/clients/${clientId}/diagnostic/22222222-2222-2222-2222-222222222222/edit`,
      ),
    ).toBe("diagnostico");
  });

  it("clientHubMoreButtonActive só em itens do Mais", () => {
    expect(clientHubMoreButtonActive("dados")).toBe(true);
    expect(clientHubMoreButtonActive("visao")).toBe(false);
  });
});

describe("buildClientHubMoreMenu — permissão antes do fallback de presença", () => {
  it("membro não vê CAC nem atalho mesmo com presença em erro", () => {
    const presence = emptyPresence();
    presence.cac = { ok: false };
    const menu = buildClientHubMoreMenu({
      clientId,
      isAdmin: false,
      canAccessVault: false,
      activeMoreKey: null,
      presence,
    });
    const labels = [...menu.modules, ...menu.add].map((i) => i.label);
    expect(labels).not.toContain("CAC");
    expect(labels).not.toContain("Adicionar custo");
  });

  it("membro não vê Cofre sem acesso mesmo com presença em erro", () => {
    const presence = emptyPresence();
    presence.credentials = { ok: false };
    const menu = buildClientHubMoreMenu({
      clientId,
      isAdmin: false,
      canAccessVault: false,
      activeMoreKey: null,
      presence,
    });
    const labels = [...menu.modules, ...menu.add].map((i) => i.label);
    expect(labels).not.toContain("Cofre");
    expect(labels).not.toContain("Nova credencial");
  });

  it("erro de presença não vaza CAC para membro com diagnóstico forçado", () => {
    const presence = emptyPresence();
    presence.cac = { ok: false };
    presence.diagnostic = { ok: false };
    const menu = buildClientHubMoreMenu({
      clientId,
      isAdmin: false,
      canAccessVault: false,
      activeMoreKey: "diagnostico",
      presence,
    });
    const keys = [...menu.modules, ...menu.add].map((i) => i.key);
    expect(keys).not.toContain("cac");
    expect(keys).not.toContain("cac-add");
    expect(menu.modules.some((m) => m.key === "diagnostico")).toBe(true);
  });
});

describe("buildClientHubMoreMenu — atalhos Adicionar para membro", () => {
  it("membro vê atalho de diagnóstico mas não de ferramenta nem CAC", () => {
    const menu = buildClientHubMoreMenu({
      clientId,
      isAdmin: false,
      canAccessVault: false,
      activeMoreKey: null,
      presence: emptyPresence(),
    });
    const addLabels = menu.add.map((i) => i.label);
    expect(addLabels).toContain("Iniciar diagnóstico");
    expect(addLabels).not.toContain("Adicionar ferramenta");
    expect(addLabels).not.toContain("Adicionar custo");
  });

  it("membro com cofre liberado vê item Cofre no Mais quando vazio", () => {
    const menu = buildClientHubMoreMenu({
      clientId,
      isAdmin: false,
      canAccessVault: true,
      activeMoreKey: null,
      presence: emptyPresence(),
    });
    expect(menu.modules.some((i) => i.label === "Cofre")).toBe(true);
    expect(menu.add.some((i) => i.label === "Nova credencial")).toBe(false);
  });
});