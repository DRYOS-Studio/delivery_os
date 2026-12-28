import type { PillVariant } from "@/components/ui/Pill";
import type { Database } from "@/lib/db/types";

type OperationStatus = Database["public"]["Enums"]["operation_status"];

/** Rótulos e variantes só para o portal público — não altera `statusLabel` interno. */
const PORTAL_STATUS: Record<
  OperationStatus,
  { label: string; variant: PillVariant }
> = {
  em_construcao: { label: "Em construção", variant: "neutral" },
  em_operacao: { label: "Em operação", variant: "sage" },
  janela_critica: { label: "Precisa de atenção", variant: "warning" },
  concluida: { label: "Concluída", variant: "ok" },
  cancelada: { label: "Cancelada", variant: "critical" },
  arquivada: { label: "Arquivada", variant: "neutral" },
};

export function publicPortalStatusLabel(status: OperationStatus): string {
  return PORTAL_STATUS[status].label;
}

export function publicPortalStatusVariant(status: OperationStatus): PillVariant {
  return PORTAL_STATUS[status].variant;
}