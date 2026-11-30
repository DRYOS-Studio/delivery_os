export type DisbursementCostLinkInput = {
  chargeOperationId: string | null;
  disbursementPartnerId: string | null;
  costOperationId: string;
  costPartnerId: string | null;
  costCategory: string;
};

export function disbursementOperationCostLinkError(
  input: DisbursementCostLinkInput,
): string | null {
  if (!input.chargeOperationId) {
    return "Cobrança sem operação vinculada.";
  }
  if (input.costOperationId !== input.chargeOperationId) {
    return "Custo não pertence à operação da cobrança.";
  }
  if (input.costCategory !== "comissoes") {
    return "Custo precisa ser da categoria Comissões.";
  }
  const disbPartner = input.disbursementPartnerId ?? null;
  const costPartner = input.costPartnerId ?? null;
  if (disbPartner !== costPartner) {
    return "Parceiro do custo difere do parceiro da despesa.";
  }
  return null;
}