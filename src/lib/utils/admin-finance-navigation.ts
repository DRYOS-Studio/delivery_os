export type AdminFinanceSection =
  | "visao"
  | "receber"
  | "pagar"
  | "configuracoes";

export type AdminFinancePagarView = "contas" | "comissoes" | "passivos";

export type AdminFinanceNavigation = {
  section: AdminFinanceSection;
  pagarView: AdminFinancePagarView;
  competenceYm: string;
};

const SECTIONS: readonly AdminFinanceSection[] = [
  "visao",
  "receber",
  "pagar",
  "configuracoes",
];

const PAGAR_VIEWS: readonly AdminFinancePagarView[] = [
  "contas",
  "comissoes",
  "passivos",
];

type LegacyTab = "receber" | "pagar-real" | "pagar";

function parseLegacyTab(raw: string | undefined): LegacyTab | null {
  if (raw === "receber" || raw === "pagar-real" || raw === "pagar") {
    return raw;
  }
  return null;
}

function parseSection(raw: string | undefined): AdminFinanceSection {
  if (raw && (SECTIONS as readonly string[]).includes(raw)) {
    return raw as AdminFinanceSection;
  }
  return "visao";
}

function parsePagarView(raw: string | undefined): AdminFinancePagarView {
  if (raw && (PAGAR_VIEWS as readonly string[]).includes(raw)) {
    return raw as AdminFinancePagarView;
  }
  return "contas";
}

/** Mês de competência (YYYY-MM) válido ou fallback. */
export function parseCompetenceYm(
  raw: string | undefined,
  defaultYm: string,
): string {
  if (raw && /^\d{4}-\d{2}$/.test(raw)) {
    return raw;
  }
  return defaultYm;
}

/** Resolve seção ativa a partir de ?secao=, ?tab= legado e sub-visão de Pagar. */
export function resolveAdminFinanceNavigation(
  params: {
    secao?: string;
    tab?: string;
    visao?: string;
    competencia?: string;
  },
  defaultCompetenceYm: string,
): AdminFinanceNavigation {
  const legacy = parseLegacyTab(params.tab);
  let section: AdminFinanceSection;
  let pagarView: AdminFinancePagarView = "contas";

  if (legacy === "receber") {
    section = "receber";
  } else if (legacy === "pagar-real") {
    section = "pagar";
    pagarView = "contas";
  } else if (legacy === "pagar") {
    section = "pagar";
    pagarView = "comissoes";
  } else {
    section = parseSection(params.secao);
    if (section === "pagar") {
      pagarView = parsePagarView(params.visao);
    }
  }

  const competenceYm = parseCompetenceYm(
    params.competencia,
    defaultCompetenceYm,
  );

  return { section, pagarView, competenceYm };
}

export const ADMIN_FINANCE_MAIN_TABS: {
  key: AdminFinanceSection;
  label: string;
}[] = [
  { key: "visao", label: "Visão geral" },
  { key: "receber", label: "Receber" },
  { key: "pagar", label: "Pagar" },
  { key: "configuracoes", label: "Configurações" },
];

export const ADMIN_FINANCE_PAGAR_SUBTABS: {
  key: AdminFinancePagarView;
  label: string;
}[] = [
  { key: "contas", label: "Contas a pagar" },
  { key: "comissoes", label: "Comissões e projeção" },
  { key: "passivos", label: "Passivos e dívidas" },
];

export function adminFinanceMainTabHref(section: AdminFinanceSection): string {
  if (section === "visao") {
    return "/admin/financeiro";
  }
  return `/admin/financeiro?secao=${section}`;
}

export function adminFinancePagarViewHref(
  view: AdminFinancePagarView,
  competenceYm?: string,
): string {
  const q = new URLSearchParams({ secao: "pagar", visao: view });
  if (competenceYm) {
    q.set("competencia", competenceYm);
  }
  return `/admin/financeiro?${q.toString()}`;
}

export function adminFinanceCompetenceHref(competenceYm: string): string {
  const q = new URLSearchParams({ competencia: competenceYm });
  return `/admin/financeiro?${q.toString()}`;
}