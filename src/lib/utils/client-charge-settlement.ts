/** Deriva líquido em caixa quando não informado explicitamente. */
export function resolveNetReceived(
  paidAmount: number | null | undefined,
  gatewayFee: number | null | undefined,
  explicitNet: number | null | undefined,
): number | null {
  if (explicitNet !== null && explicitNet !== undefined) {
    return explicitNet;
  }
  if (paidAmount === null || paidAmount === undefined) {
    return null;
  }
  const fee = gatewayFee ?? 0;
  return Math.max(0, Math.round((paidAmount - fee) * 100) / 100);
}