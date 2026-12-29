import type { OperationHubPresence } from "@/lib/db/queries/operation-hub-presence";
import {
  hubMoreVisibleAfterPermission,
  type HubMoreMenuGroups,
  type HubMoreMenuItem,
  type HubPresenceResult,
} from "@/lib/utils/hub-more-menu";

export type OperationTabKey =
  | "visao"
  | "frentes"
  | "cofre"
  | "briefing"
  | "eventos"
  | "anexos"
  | "sla"
  | "interno"
  | "custos"
  | "publico";

export const OPERATION_PRIMARY_KEYS: readonly OperationTabKey[] = [
  "visao",
  "frentes",
  "eventos",
  "cofre",
  "custos",
];

const MORE_TAB_KEYS = new Set<OperationTabKey>([
  "briefing",
  "anexos",
  "sla",
  "interno",
  "publico",
]);

export function isOperationMoreTabKey(key: OperationTabKey): boolean {
  return MORE_TAB_KEYS.has(key);
}

export function operationHubMoreButtonActive(active: OperationTabKey): boolean {
  return isOperationMoreTabKey(active);
}

export type OperationPrimaryTab = {
  key: OperationTabKey;
  label: string;
  count?: number;
};

export function buildOperationPrimaryTabs(input: {
  isAdmin: boolean;
  showCosts: boolean;
  canAccessVault: boolean;
  frentesCount: number;
  eventosCount: number;
  costsCount?: number;
  credentialsCount?: number;
}): OperationPrimaryTab[] {
  const tabs: OperationPrimaryTab[] = [
    { key: "visao", label: "Visão geral" },
    { key: "frentes", label: "Frentes", count: input.frentesCount },
    {
      key: "eventos",
      label: "Reuniões & Decisões",
      count: input.eventosCount,
    },
  ];
  if (input.canAccessVault) {
    tabs.push({
      key: "cofre",
      label: "Cofre",
      ...(input.credentialsCount !== undefined
        ? { count: input.credentialsCount }
        : {}),
    });
  }
  if (input.isAdmin && input.showCosts) {
    tabs.push({
      key: "custos",
      label: "Custos",
      ...(input.costsCount !== undefined ? { count: input.costsCount } : {}),
    });
  }
  return tabs;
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
  allowEmptyAdd: boolean;
  count?: number;
  meta?: string;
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
    count,
    meta,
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

  const moduleItem = (): HubMoreMenuItem => ({
    key,
    label: moduleLabel,
    href: moduleHref,
    ...(count !== undefined ? { count } : {}),
    ...(meta ? { meta } : {}),
  });

  if (forceShow) {
    modules.push(moduleItem());
    return;
  }

  if (!presence.ok) {
    modules.push(moduleItem());
    return;
  }

  if (presence.hasRecords) {
    modules.push(moduleItem());
    return;
  }

  if (allowEmptyAdd && addLabel && addHref) {
    add.push({ key: `${key}-add`, label: addLabel, href: addHref });
  }
}

export type BuildOperationHubMoreInput = {
  operationId: string;
  isAdmin: boolean;
  showAreaTab: boolean;
  activeTab: OperationTabKey;
  presence: OperationHubPresence;
  attachmentsCount: number;
  openIncidentsCount: number;
  areaTasksCount: number;
  briefingHas: boolean;
  briefingMeta?: string;
};

export function buildOperationHubMoreMenu(
  input: BuildOperationHubMoreInput,
): HubMoreMenuGroups {
  const {
    operationId,
    isAdmin,
    showAreaTab,
    activeTab,
    presence,
    attachmentsCount,
    openIncidentsCount,
    areaTasksCount,
    briefingHas,
    briefingMeta,
  } = input;

  const modules: HubMoreMenuItem[] = [];
  const add: HubMoreMenuItem[] = [];
  const base = `/operations/${operationId}`;
  const force = (key: OperationTabKey) => activeTab === key;

  const briefingPresence: HubPresenceResult = {
    ok: true,
    hasRecords: briefingHas,
  };

  if (briefingHas || force("briefing")) {
    modules.push({
      key: "briefing",
      label: "Briefing",
      href: `${base}/briefing`,
      ...(briefingMeta ? { meta: briefingMeta } : {}),
    });
  } else {
    add.push({
      key: "briefing-add",
      label: "Criar briefing",
      href: `${base}/briefing`,
    });
  }

  const attachmentsPresence: HubPresenceResult = {
    ok: true,
    hasRecords: attachmentsCount > 0,
  };

  pushMoreEntry(modules, add, {
    key: "anexos",
    moduleLabel: "Anexos",
    moduleHref: `${base}?tab=anexos`,
    addLabel: "Adicionar anexo",
    addHref: `${base}?tab=anexos`,
    permitted: true,
    presence: attachmentsPresence,
    forceShow: force("anexos"),
    allowEmptyAdd: true,
    ...(attachmentsCount > 0 ? { count: attachmentsCount } : {}),
  });

  pushMoreEntry(modules, add, {
    key: "sla",
    moduleLabel: "SLA",
    moduleHref: `${base}?tab=sla`,
    addLabel: "Registrar incidente",
    addHref: `${base}/incidents/new`,
    permitted: true,
    presence: presence.anySlaIncident,
    forceShow: force("sla"),
    allowEmptyAdd: true,
    ...(openIncidentsCount > 0 ? { count: openIncidentsCount } : {}),
  });

  if (showAreaTab) {
    const areaPresence: HubPresenceResult = {
      ok: true,
      hasRecords: areaTasksCount > 0,
    };
    pushMoreEntry(modules, add, {
      key: "interno",
      moduleLabel: "Área / Interno",
      moduleHref: `${base}?tab=interno`,
      permitted: true,
      presence: areaPresence,
      forceShow: force("interno"),
      allowEmptyAdd: false,
      ...(areaTasksCount > 0 ? { count: areaTasksCount } : {}),
    });
  }

  pushMoreEntry(modules, add, {
    key: "publico",
    moduleLabel: "Acesso público",
    moduleHref: `${base}?tab=publico`,
    addLabel: "Criar acesso público",
    addHref: `${base}?tab=publico`,
    permitted: true,
    presence: presence.publicLinks,
    forceShow: force("publico"),
    allowEmptyAdd: isAdmin,
  });

  return { modules, add };
}

export type NormalizeOperationTabInput = {
  raw: string | undefined;
  isAdmin: boolean;
  showAreaTab: boolean;
  canAccessVault: boolean;
};

/**
 * `cofre` permanece na URL mesmo sem permissão para renderizar o gate de acesso.
 */
export function normalizeOperationTab({
  raw,
  isAdmin,
  showAreaTab,
  canAccessVault,
}: NormalizeOperationTabInput): OperationTabKey {
  if (raw === "cofre") return "cofre";

  const allowed: ReadonlyArray<OperationTabKey> = [
    "visao",
    "frentes",
    "briefing",
    "eventos",
    "anexos",
    "sla",
    "publico",
    ...(canAccessVault ? (["cofre"] as const) : []),
    ...(showAreaTab ? (["interno"] as const) : []),
    ...(isAdmin ? (["custos"] as const) : []),
  ];
  return allowed.includes(raw as OperationTabKey)
    ? (raw as OperationTabKey)
    : "visao";
}