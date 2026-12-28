import type { ClientHubPresence } from "@/lib/db/queries/client-hub-presence";
import {
  CLIENT_HUB_TABS,
  type ClientHubTabDef,
  type ClientHubTabKey,
} from "@/lib/utils/client-hub-tabs";
import {
  hubMoreVisibleAfterPermission,
  type HubMoreMenuGroups,
  type HubMoreMenuItem,
  type HubPresenceResult,
} from "@/lib/utils/hub-more-menu";

const PRIMARY_ORDER: readonly ClientHubTabKey[] = [
  "visao",
  "tarefas",
  "operacoes",
  "contratos",
  "cobrancas",
];

const MORE_KEYS = new Set<ClientHubTabKey>([
  "dados",
  "cofre",
  "pessoas",
  "ferramentas",
  "cac",
  "diagnostico",
]);

const DIAGNOSTIC_PATH = /^\/clients\/[^/]+\/diagnostic(\/|$)/;

export function isClientHubMoreTabKey(key: ClientHubTabKey): boolean {
  return MORE_KEYS.has(key);
}

export function clientHubPrimaryTabs(
  isAdmin: boolean,
): readonly ClientHubTabDef[] {
  return PRIMARY_ORDER.filter((key) => {
    const def = CLIENT_HUB_TABS.find((t) => t.key === key);
    if (!def) return false;
    if (def.adminOnly && !isAdmin) return false;
    return true;
  }).map((key) => CLIENT_HUB_TABS.find((t) => t.key === key)!);
}

export function clientHubActiveTabFromPathname(
  clientId: string,
  pathname: string,
): ClientHubTabKey {
  const base = `/clients/${clientId}`;
  if (pathname === base || pathname === `${base}/`) return "visao";

  if (DIAGNOSTIC_PATH.test(pathname)) return "diagnostico";

  for (const t of CLIENT_HUB_TABS) {
    if (t.key === "visao") continue;
    const href = t.href(clientId);
    if (pathname === href || pathname.startsWith(`${href}/`)) return t.key;
  }
  return "visao";
}

export function clientHubMoreMenuActive(
  active: ClientHubTabKey,
): ClientHubTabKey | null {
  return isClientHubMoreTabKey(active) ? active : null;
}

export function clientHubMoreButtonActive(active: ClientHubTabKey): boolean {
  return isClientHubMoreTabKey(active);
}

export type BuildClientHubMoreInput = {
  clientId: string;
  isAdmin: boolean;
  canAccessVault: boolean;
  activeMoreKey: ClientHubTabKey | null;
  presence: ClientHubPresence;
};

function tabHref(key: ClientHubTabKey, clientId: string): string {
  const def = CLIENT_HUB_TABS.find((t) => t.key === key);
  return def ? def.href(clientId) : `/clients/${clientId}`;
}

type MoreEntryConfig = {
  key: string;
  moduleLabel: string;
  moduleHref: string;
  addLabel?: string;
  addHref?: string;
  permitted: boolean;
  presence: HubPresenceResult;
  forceShow: boolean;
  /** Mostrar atalho Adicionar quando vazio (após checar permissão). */
  allowEmptyAdd: boolean;
};

function pushMoreEntry(
  modules: HubMoreMenuItem[],
  add: HubMoreMenuItem[],
  config: MoreEntryConfig,
): void {
  const {
    key,
    moduleLabel,
    moduleHref,
    addLabel,
    addHref,
    permitted,
    presence,
    forceShow,
    allowEmptyAdd,
  } = config;

  if (
    !hubMoreVisibleAfterPermission(
      permitted,
      presence,
      allowEmptyAdd,
      forceShow,
    )
  ) {
    return;
  }

  if (forceShow) {
    modules.push({ key, label: moduleLabel, href: moduleHref });
    return;
  }

  if (!presence.ok) {
    modules.push({ key, label: moduleLabel, href: moduleHref });
    return;
  }

  if (presence.hasRecords) {
    modules.push({ key, label: moduleLabel, href: moduleHref });
    return;
  }

  if (allowEmptyAdd && addLabel && addHref) {
    add.push({ key: `${key}-add`, label: addLabel, href: addHref });
  }
}

export function buildClientHubMoreMenu(
  input: BuildClientHubMoreInput,
): HubMoreMenuGroups {
  const { clientId, isAdmin, canAccessVault, activeMoreKey, presence } = input;
  const modules: HubMoreMenuItem[] = [];
  const add: HubMoreMenuItem[] = [];

  const force = (key: ClientHubTabKey) => activeMoreKey === key;

  modules.push({
    key: "dados",
    label: "Dados",
    href: tabHref("dados", clientId),
  });

  pushMoreEntry(modules, add, {
    key: "cofre",
    moduleLabel: "Cofre",
    moduleHref: tabHref("cofre", clientId),
    addLabel: "Nova credencial",
    addHref: `/clients/${clientId}/cofre/new`,
    permitted: isAdmin || canAccessVault,
    presence: presence.credentials,
    forceShow: force("cofre"),
    allowEmptyAdd: isAdmin || canAccessVault,
  });

  pushMoreEntry(modules, add, {
    key: "pessoas",
    moduleLabel: "Pessoas",
    moduleHref: tabHref("pessoas", clientId),
    permitted: true,
    presence: presence.externalPersons,
    forceShow: force("pessoas"),
    allowEmptyAdd: false,
  });

  pushMoreEntry(modules, add, {
    key: "ferramentas",
    moduleLabel: "Ferramentas",
    moduleHref: tabHref("ferramentas", clientId),
    addLabel: "Adicionar ferramenta",
    addHref: tabHref("ferramentas", clientId),
    permitted: true,
    presence: presence.tooling,
    forceShow: force("ferramentas"),
    allowEmptyAdd: isAdmin,
  });

  pushMoreEntry(modules, add, {
    key: "cac",
    moduleLabel: "CAC",
    moduleHref: tabHref("cac", clientId),
    addLabel: "Adicionar custo",
    addHref: `/clients/${clientId}/cac/new`,
    permitted: isAdmin,
    presence: presence.cac,
    forceShow: force("cac"),
    allowEmptyAdd: isAdmin,
  });

  pushMoreEntry(modules, add, {
    key: "diagnostico",
    moduleLabel: "Diagnóstico",
    moduleHref: `/clients/${clientId}/diagnostic`,
    addLabel: "Iniciar diagnóstico",
    addHref: `/clients/${clientId}/diagnostic/new`,
    permitted: true,
    presence: presence.diagnostic,
    forceShow: force("diagnostico"),
    allowEmptyAdd: true,
  });

  return { modules, add };
}