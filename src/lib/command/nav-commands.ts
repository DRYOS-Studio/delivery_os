import type { Role } from "@/lib/auth/server";

export type NavCommandItem = {
  id: string;
  label: string;
  href: string;
  /** Palavras extras para busca na paleta (minúsculas, sem acento opcional). */
  keywords?: string;
};

const WORKSPACE_NAV: readonly NavCommandItem[] = [
  { id: "nav-home", label: "Home", href: "/", keywords: "início painel" },
  { id: "nav-tasks", label: "Tarefas", href: "/tasks" },
  { id: "nav-task-templates", label: "Modelos de tarefa", href: "/task-templates", keywords: "modelos templates" },
  { id: "nav-clients", label: "Clientes", href: "/clients" },
  { id: "nav-operations", label: "Operações", href: "/operations" },
  { id: "nav-persons", label: "Pessoas", href: "/persons" },
  { id: "nav-profile", label: "Meu perfil", href: "/profile" },
];

const ADMIN_NAV: readonly NavCommandItem[] = [
  { id: "nav-admin-dashboard", label: "Painel admin", href: "/admin/dashboard", keywords: "admin" },
  { id: "nav-catalog-villains", label: "Catálogo · Vilões", href: "/catalog" },
  { id: "nav-catalog-products", label: "Catálogo · Produtos", href: "/catalog/products" },
  { id: "nav-catalog-quick-wins", label: "Catálogo · Quick Wins", href: "/catalog/quick-wins" },
  { id: "nav-admin-areas", label: "Áreas", href: "/admin/areas" },
  { id: "nav-admin-task-statuses", label: "Status de tarefas", href: "/admin/task-statuses" },
  { id: "nav-admin-client-fields", label: "Campos de cliente", href: "/admin/client-fields" },
  { id: "nav-admin-parceiros", label: "Parceiros", href: "/admin/parceiros" },
  { id: "nav-admin-financeiro", label: "Financeiro", href: "/admin/financeiro" },
  { id: "nav-admin-financeiro-receber", label: "Financeiro · Receber", href: "/admin/financeiro?secao=receber", keywords: "cobranças receber" },
  { id: "nav-admin-financeiro-pagar", label: "Financeiro · Pagar", href: "/admin/financeiro?secao=pagar", keywords: "pagar contas" },
  { id: "nav-admin-settings", label: "Administração", href: "/admin", keywords: "configurações admin" },
];

/** Rotas que só admin pode ver na paleta (Ir para e recentes). */
export function isAdminPaletteHref(href: string): boolean {
  const path = href.split("?")[0] ?? href;
  if (path === "/admin" || path.startsWith("/admin/")) return true;
  if (path === "/catalog" || path.startsWith("/catalog/")) return true;
  return false;
}

export function navCommandsForRole(role: Role): NavCommandItem[] {
  if (role === "partner") return [];
  const items = [...WORKSPACE_NAV];
  if (role === "admin") items.push(...ADMIN_NAV);
  return items;
}

export function filterNavCommands(
  items: readonly NavCommandItem[],
  query: string,
  limit = 5,
): NavCommandItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items.slice(0, limit);
  const scored = items
    .map((item) => {
      const hay = `${item.label} ${item.keywords ?? ""} ${item.href}`.toLowerCase();
      const idx = hay.indexOf(q);
      return { item, idx };
    })
    .filter((x) => x.idx >= 0)
    .sort((a, b) => a.idx - b.idx || a.item.label.localeCompare(b.item.label));
  return scored.slice(0, limit).map((x) => x.item);
}

export function primaryNavShortcuts(role: Role): NavCommandItem[] {
  const all = navCommandsForRole(role);
  const pick = (href: string) => all.find((n) => n.href === href);
  const shortcuts: NavCommandItem[] = [];
  for (const href of ["/", "/tasks", "/clients", "/operations"] as const) {
    const item = pick(href);
    if (item) shortcuts.push(item);
  }
  if (role === "admin") {
    const fin = pick("/admin/financeiro");
    if (fin) shortcuts.push(fin);
  }
  return shortcuts.slice(0, 5);
}

export type CommandRecentEntry = {
  id: string;
  type: "nav" | "client" | "operation" | "task";
  label: string;
  href: string;
};

export function revalidateCommandRecents(
  recents: readonly CommandRecentEntry[],
  role: Role,
): CommandRecentEntry[] {
  if (role === "partner") return [];
  const isAdmin = role === "admin";
  return recents.filter((r) => {
    if (r.type === "nav" || isAdminPaletteHref(r.href)) {
      return isAdmin || !isAdminPaletteHref(r.href);
    }
    return true;
  });
}

export const COMMAND_RECENTS_STORAGE_KEY = "dryos-command-palette-recents-v1";