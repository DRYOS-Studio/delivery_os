import { isActiveStatus, type OperationStatus } from "@/lib/utils/operation-status";

type ClientEmbed =
  | { archived_at: string | null }
  | { archived_at: string | null }[]
  | null;

export type DashboardOperationRow = {
  id: string;
  archived_at: string | null;
  status: string;
  is_delivery?: boolean | null;
  client: ClientEmbed;
};

function clientArchived(client: ClientEmbed): boolean {
  const one = Array.isArray(client) ? (client[0] ?? null) : client;
  return one?.archived_at != null;
}

/** Operação ativa para KPI do painel de entrega (/) — opcionalmente só `is_delivery`. */
export function isDashboardActiveDeliveryOperation(
  o: DashboardOperationRow,
  options: { deliveryOnly?: boolean } = {},
): boolean {
  if (o.archived_at) return false;
  if (!isActiveStatus(o.status as OperationStatus)) return false;
  if (clientArchived(o.client)) return false;
  if (options.deliveryOnly && o.is_delivery === false) return false;
  return true;
}