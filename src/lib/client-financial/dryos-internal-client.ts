/** Slug canônico do cliente DRYOS (custo interno), quando cadastrado assim. */
export const DRYOS_INTERNAL_CLIENT_SLUG = "dryos";

export function isDryosInternalFinancialClient(input: {
  clientSlug: string;
  activeOperations: ReadonlyArray<{ isDelivery: boolean }>;
}): boolean {
  if (input.clientSlug === DRYOS_INTERNAL_CLIENT_SLUG) return true;
  const ops = input.activeOperations;
  if (ops.length === 0) return false;
  return ops.every((o) => o.isDelivery === false);
}