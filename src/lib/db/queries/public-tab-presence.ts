import { createAdmin } from "@/lib/db/client";

/** Checagem leve: existe reunião ou decisão visível ao cliente? */
async function hasPublicEvents(operationId: string): Promise<boolean> {
  const admin = createAdmin();
  const [meetings, decisions] = await Promise.all([
    admin
      .from("meetings")
      .select("id", { count: "exact", head: true })
      .eq("operation_id", operationId)
      .eq("visibility", "cliente"),
    admin
      .from("decisions")
      .select("id", { count: "exact", head: true })
      .eq("operation_id", operationId)
      .eq("visibility", "cliente"),
  ]);
  if (meetings.error) {
    throw new Error(`hasPublicEvents/meetings: ${meetings.error.message}`);
  }
  if (decisions.error) {
    throw new Error(`hasPublicEvents/decisions: ${decisions.error.message}`);
  }
  return (meetings.count ?? 0) > 0 || (decisions.count ?? 0) > 0;
}

async function hasPublicStandaloneAttachments(
  operationId: string,
): Promise<boolean> {
  const admin = createAdmin();
  const { count, error } = await admin
    .from("attachments")
    .select("id", { count: "exact", head: true })
    .eq("operation_id", operationId)
    .is("meeting_id", null)
    .eq("visibility", "cliente");
  if (error) {
    throw new Error(
      `hasPublicStandaloneAttachments: ${error.message}`,
    );
  }
  return (count ?? 0) > 0;
}

async function hasPublicIncident(operationId: string): Promise<boolean> {
  const admin = createAdmin();
  const { count, error } = await admin
    .from("sla_incidents")
    .select("id", { count: "exact", head: true })
    .eq("operation_id", operationId)
    .neq("status", "cancelled");
  if (error) {
    throw new Error(`hasPublicIncident: ${error.message}`);
  }
  return (count ?? 0) > 0;
}

export type PublicTabPresence = {
  frentes: boolean;
  eventos: boolean;
  anexos: boolean;
  sla: boolean;
};

export async function fetchPublicTabPresence(
  operationId: string,
  slaHours: {
    responseHours: number | null;
    resolutionHours: number | null;
  },
): Promise<PublicTabPresence> {
  const hasSlaHours =
    slaHours.responseHours !== null || slaHours.resolutionHours !== null;

  const [eventos, anexos, hasIncident] = await Promise.all([
    hasPublicEvents(operationId),
    hasPublicStandaloneAttachments(operationId),
    hasSlaHours ? Promise.resolve(false) : hasPublicIncident(operationId),
  ]);

  return {
    frentes: false,
    eventos,
    anexos,
    sla: hasSlaHours || hasIncident,
  };
}