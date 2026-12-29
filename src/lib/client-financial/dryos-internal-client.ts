/** Slug canônico do cliente DRYOS (custo interno), quando cadastrado assim. */
export const DRYOS_INTERNAL_CLIENT_SLUG = "dryos";

export function isDryosInternalFinancialClient(clientSlug: string): boolean {
  return clientSlug === DRYOS_INTERNAL_CLIENT_SLUG;
}