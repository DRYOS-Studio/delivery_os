import { describe, expect, it } from "vitest";
import {
  filterNavCommands,
  isAdminPaletteHref,
  navCommandsForRole,
  primaryNavShortcuts,
  revalidateCommandRecents,
  type CommandRecentEntry,
} from "@/lib/command/nav-commands";

describe("navCommandsForRole", () => {
  it("member não recebe rotas de Admin em Ir para", () => {
    const items = navCommandsForRole("member");
    const hrefs = items.map((i) => i.href);
    expect(hrefs.some((h) => h.startsWith("/admin"))).toBe(false);
    expect(hrefs.some((h) => h.startsWith("/catalog"))).toBe(false);
    expect(hrefs).toContain("/tasks");
    expect(hrefs).toContain("/clients");
  });

  it("admin recebe rotas de Admin", () => {
    const items = navCommandsForRole("admin");
    const hrefs = items.map((i) => i.href);
    expect(hrefs).toContain("/admin/dashboard");
    expect(hrefs).toContain("/admin/financeiro");
    expect(hrefs).toContain("/catalog");
  });

  it("partner não recebe comandos de navegação", () => {
    expect(navCommandsForRole("partner")).toEqual([]);
  });
});

describe("filterNavCommands", () => {
  it("limita a no máximo 5 resultados", () => {
    const all = navCommandsForRole("admin");
    const filtered = filterNavCommands(all, "a", 5);
    expect(filtered.length).toBeLessThanOrEqual(5);
  });
});

describe("primaryNavShortcuts e recentes", () => {
  const adminRecent: CommandRecentEntry = {
    id: "nav-admin-financeiro",
    type: "nav",
    label: "Financeiro",
    href: "/admin/financeiro",
  };

  it("revalidação esconde recentes de Admin para member", () => {
    const out = revalidateCommandRecents([adminRecent], "member");
    expect(out).toEqual([]);
  });

  it("admin mantém recentes de Admin", () => {
    const out = revalidateCommandRecents([adminRecent], "admin");
    expect(out).toHaveLength(1);
  });

  it("atalhos principais de member não incluem financeiro", () => {
    const shortcuts = primaryNavShortcuts("member");
    expect(shortcuts.every((s) => !isAdminPaletteHref(s.href))).toBe(true);
  });

  it("atalhos principais de admin podem incluir financeiro", () => {
    const shortcuts = primaryNavShortcuts("admin");
    expect(shortcuts.some((s) => s.href.startsWith("/admin/financeiro"))).toBe(
      true,
    );
  });
});