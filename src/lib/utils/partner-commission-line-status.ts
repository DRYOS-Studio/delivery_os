import type { PillVariant } from "@/components/ui/Pill";
import { formatDateBR } from "@/lib/utils/date";

/** Campos da linha do snapshot de comissões usados para o status exibido. */
export type PartnerCommissionLineForStatus = {
  kind: string;
  paidAmount: number;
  pendingAmount: number;
  paidAt: string | null;
};

export type PartnerCommissionLineStatus = {
  state: "pago" | "parcial" | "pendente" | "ajuste";
  label: string;
  variant: PillVariant;
};

function paidSuffix(paidAt: string | null): string {
  return paidAt ? ` em ${formatDateBR(paidAt)}` : "";
}

/**
 * Status da linha no portal/ficha do parceiro. "Pago" vem da despesa do recebimento
 * (client_charge_disbursements.paid_at) — desfazer o pagamento na cobrança volta a "Pendente".
 */
export function partnerCommissionLineStatus(
  line: PartnerCommissionLineForStatus,
): PartnerCommissionLineStatus {
  if (line.kind === "ajuste_manual") {
    return { state: "ajuste", label: `Ajuste pago${paidSuffix(line.paidAt)}`, variant: "neutral" };
  }
  if (line.pendingAmount <= 0 && line.paidAmount > 0) {
    return { state: "pago", label: `Pago${paidSuffix(line.paidAt)}`, variant: "sage" };
  }
  if (line.pendingAmount > 0 && line.paidAmount > 0) {
    return {
      state: "parcial",
      label: `Pago em parte${paidSuffix(line.paidAt)}`,
      variant: "warning",
    };
  }
  return { state: "pendente", label: "Pendente", variant: "warning" };
}
