export type VaultPaths = {
  listHref: string;
  newHref: string;
  editHref: (credentialId: string) => string;
};

export function clientVaultPaths(clientId: string): VaultPaths {
  const base = `/clients/${clientId}/cofre`;
  return {
    listHref: base,
    newHref: `${base}/new`,
    editHref: (credentialId) => `${base}/${credentialId}/edit`,
  };
}

export function operationVaultPaths(operationId: string): VaultPaths {
  return {
    listHref: `/operations/${operationId}?tab=cofre`,
    newHref: `/operations/${operationId}/cofre/new`,
    editHref: (credentialId) =>
      `/operations/${operationId}/cofre/${credentialId}/edit`,
  };
}