/** Resultado de consulta de presença (existência de registros). */
export type HubPresenceResult =
  | { ok: true; hasRecords: boolean }
  | { ok: false };

export type HubMoreMenuItem = {
  key: string;
  label: string;
  href: string;
  count?: number;
  meta?: string;
};

export type HubMoreMenuGroups = {
  modules: HubMoreMenuItem[];
  add: HubMoreMenuItem[];
};

/**
 * Decide visibilidade após filtro de permissão.
 * `forceShow` = usuário está na rota/tab do item (URL direta).
 */
export function hubMoreVisibleAfterPermission(
  permitted: boolean,
  presence: HubPresenceResult,
  showWhenEmpty: boolean,
  forceShow: boolean,
): boolean {
  if (!permitted) return false;
  if (forceShow) return true;
  if (!presence.ok) return true;
  return showWhenEmpty || presence.hasRecords;
}

export function hubMoreHasRecords(
  presence: HubPresenceResult,
  forceShow: boolean,
): boolean {
  if (forceShow) return true;
  if (!presence.ok) return true;
  return presence.hasRecords;
}