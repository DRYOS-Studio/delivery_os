import { sectionPathname } from "@/lib/navigation/section-path";

/** Títulos neutros para skeleton — alinhados aos rótulos do menu visível ao membro. */
const SECTION_TITLES: Record<string, string> = {
  "/": "Hoje",
  "/tasks": "Tarefas",
  "/task-templates": "Modelos",
  "/clients": "Clientes",
  "/operations": "Operações",
  "/persons": "Pessoas",
  "/profile": "Meu perfil",
};

const ADMIN_SECTION_TITLES: Record<string, string> = {
  "/admin": "Admin",
  "/admin/dashboard": "Painel",
  "/catalog": "Vilões",
  "/catalog/products": "Produtos",
  "/catalog/quick-wins": "Quick Wins",
  "/admin/areas": "Áreas",
  "/admin/task-statuses": "Status tarefas",
  "/admin/client-fields": "Campos cliente",
  "/admin/parceiros": "Parceiros",
  "/admin/financeiro": "Financeiro",
};

export function sectionTitleForHref(
  href: string,
  opts: { isAdmin: boolean },
): string {
  const path = sectionPathname(href);
  const adminTitle = ADMIN_SECTION_TITLES[path];
  if (adminTitle) {
    return opts.isAdmin ? adminTitle : "Carregando";
  }
  return SECTION_TITLES[path] ?? "Carregando";
}