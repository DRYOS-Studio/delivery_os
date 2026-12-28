import { getProfile } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import { getPersonExternalContact, getPersonExternalContactsMap } from "@/lib/db/queries/person-external-contacts";
import { calendarDateLocalToday } from "@/lib/utils/calendar-date";
import { assigneeDisplayName, type TaskAssigneeOption } from "@/lib/utils/task-assignees";
import type { Database } from "@/lib/db/types";

export type PersonDetail = Database["public"]["Tables"]["persons"]["Row"] & {
  hourly_rate?: number | null;
  monthly_compensation?: number | null;
  contracted_weekly_hours?: number | null;
};

export type PersonKindFilter = "internal" | "external" | undefined;

export type PersonListItem = {
  id: string;
  name: string;
  kind: "internal" | "external";
  specialty: string | null;
  externalRole: string | null;
  email: string | null;
  whatsapp: string | null;
  clientId: string | null;
  clientName: string | null;
};

export type PersonAllocationItem = {
  allocationId: string;
  role: "responsavel" | "executor" | "aprovador" | "plantao";
  capacityWeeklyPct: number;
  frente: {
    id: string;
    name: string;
    cycleType: "a" | "b" | "c" | "d" | "e";
  };
  operation: {
    id: string;
    name: string;
    clientName: string;
  };
};

export type ExternalPersonItem = {
  id: string;
  name: string;
  email: string | null;
  externalRole: string;
};

export type InternalPersonItem = {
  id: string;
  name: string;
};

export async function listPersons(
  options: { kind?: PersonKindFilter; search?: string | undefined } = {},
): Promise<PersonListItem[]> {
  const supabase = await createServer();
  let query = supabase
    .from("persons")
    .select(
      `
      id, name, kind, specialty, external_role, email, whatsapp, client_id,
      client:clients(name)
      `,
    )
    .is("archived_at", null)
    .order("name", { ascending: true });

  if (options.kind) {
    query = query.eq("kind", options.kind);
  }
  const search = options.search?.trim();
  if (search) {
    const escaped = search.replace(/[%_]/g, (m) => `\\${m}`);
    query = query.or(`name.ilike.%${escaped}%,email.ilike.%${escaped}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(`listPersons: ${error.message}`);
  const profile = await getProfile();
  const isAdmin = profile?.role === "admin";
  const externalIds = (data ?? [])
    .filter((p) => p.kind === "external")
    .map((p) => p.id);
  const contactMap = isAdmin
    ? await getPersonExternalContactsMap(externalIds)
    : new Map();
  return (data ?? []).map((p): PersonListItem => {
    const externalEmail =
      p.kind === "external" && isAdmin
        ? contactMap.get(p.id)?.email ?? null
        : null;
    const externalWhatsapp =
      p.kind === "external" && isAdmin
        ? (p.whatsapp ?? contactMap.get(p.id)?.phone ?? null)
        : null;
    return {
      id: p.id,
      name: p.name,
      kind: p.kind,
      specialty: p.specialty,
      externalRole: p.external_role,
      email: p.kind === "internal" ? p.email : externalEmail,
      whatsapp: p.kind === "internal" ? p.whatsapp : externalWhatsapp,
      clientId: p.client_id,
      clientName: p.client?.name ?? null,
    };
  });
}

export async function getPerson(id: string): Promise<PersonDetail | null> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("persons")
    .select("*")
    .eq("id", id)
    .is("archived_at", null)
    .maybeSingle();
  if (error) throw new Error(`getPerson: ${error.message}`);
  if (!data) return null;

  if (data.kind === "external") {
    const profile = await getProfile();
    if (profile?.role === "admin") {
      const contacts = await getPersonExternalContact(id);
      return {
        ...data,
        email: contacts?.email ?? null,
        whatsapp: data.whatsapp ?? contacts?.phone ?? null,
      };
    }
    return { ...data, email: null, whatsapp: null };
  }
  const profile = await getProfile();
  if (profile?.role !== "admin") return data;
  const { data: comp, error: compErr } = await supabase
    .from("person_compensation")
    .select("hourly_rate, monthly_compensation, contracted_weekly_hours")
    .eq("person_id", id)
    .maybeSingle();
  if (compErr) throw new Error(`getPerson.compensation: ${compErr.message}`);
  return {
    ...data,
    hourly_rate: comp?.hourly_rate ?? null,
    monthly_compensation: comp?.monthly_compensation ?? null,
    contracted_weekly_hours: comp?.contracted_weekly_hours ?? null,
  };
}

export async function countActivePersons(): Promise<{
  internal: number;
  external: number;
  total: number;
}> {
  const supabase = await createServer();
  const [intRes, extRes] = await Promise.all([
    supabase
      .from("persons")
      .select("id", { count: "exact", head: true })
      .eq("kind", "internal")
      .is("archived_at", null),
    supabase
      .from("persons")
      .select("id", { count: "exact", head: true })
      .eq("kind", "external")
      .is("archived_at", null),
  ]);
  if (intRes.error)
    throw new Error(`countActivePersons(int): ${intRes.error.message}`);
  if (extRes.error)
    throw new Error(`countActivePersons(ext): ${extRes.error.message}`);
  const internal = intRes.count ?? 0;
  const external = extRes.count ?? 0;
  return { internal, external, total: internal + external };
}

/**
 * Alocações **abertas** da pessoa. "Aberta" é o predicado que os leitores usam
 * (`operation-costs.ts`, `public-report.ts`): `end_date IS NULL OR end_date > hoje`.
 *
 * Antes contava qualquer alocação que já tivesse existido, sem filtrar `end_date` —
 * mesmo defeito de `frenteHasActiveAllocations` (removida na #159). Acertava por
 * acidente enquanto nenhuma alocação era encerrada; a cascata da #159 passou a
 * escrever `end_date`, e aí a pessoa ficaria inarquivável para sempre.
 */
export async function countActiveAllocationsByPerson(
  personId: string,
): Promise<number> {
  const supabase = await createServer();
  const hoje = calendarDateLocalToday();
  const { count, error } = await supabase
    .from("allocations")
    .select("id", { count: "exact", head: true })
    .eq("person_id", personId)
    .or(`end_date.is.null,end_date.gt.${hoje}`);
  if (error)
    throw new Error(`countActiveAllocationsByPerson: ${error.message}`);
  return count ?? 0;
}

export async function personHasActiveAllocations(
  personId: string,
): Promise<boolean> {
  return (await countActiveAllocationsByPerson(personId)) > 0;
}

export async function getPersonAllocations(
  personId: string,
): Promise<PersonAllocationItem[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("allocations")
    .select(
      `
      id, role, capacity_weekly_pct,
      frente:frentes!fk_allocations_frente_id(
        id, name, cycle_type, archived_at,
        operation:operations!fk_frentes_operation_id(
          id, name, archived_at, status,
          client:clients(name)
        )
      )
      `,
    )
    .eq("person_id", personId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`getPersonAllocations: ${error.message}`);
  if (!data) return [];

  return data
    .filter(
      (a) =>
        a.frente &&
        a.frente.archived_at === null &&
        a.frente.operation &&
        a.frente.operation.archived_at === null,
    )
    .map((a): PersonAllocationItem => ({
      allocationId: a.id,
      role: a.role,
      capacityWeeklyPct: Number(a.capacity_weekly_pct),
      frente: {
        id: a.frente!.id,
        name: a.frente!.name,
        cycleType: a.frente!.cycle_type,
      },
      operation: {
        id: a.frente!.operation!.id,
        name: a.frente!.operation!.name,
        clientName: a.frente!.operation!.client?.name ?? "—",
      },
    }));
}

export async function listInternalPersons(): Promise<InternalPersonItem[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("persons")
    .select("id, name")
    .eq("kind", "internal")
    .is("archived_at", null)
    .order("name", { ascending: true });
  if (error) throw new Error(`listInternalPersons: ${error.message}`);
  return data ?? [];
}

/**
 * Opções de responsável de tarefa: internos + externos do cliente da operação.
 * Sem operationId (criação rápida), traz externos visíveis pela RLS com clientId
 * pro form filtrar pela operação escolhida. Nunca seleciona contato.
 */
export async function listTaskAssigneeOptions(
  operationId?: string,
): Promise<TaskAssigneeOption[]> {
  const supabase = await createServer();
  let externalFilter = "kind.eq.external";
  if (operationId) {
    const { data: op, error: opError } = await supabase
      .from("operations")
      .select("client_id")
      .eq("id", operationId)
      .maybeSingle();
    if (opError) throw new Error(`listTaskAssigneeOptions: ${opError.message}`);
    externalFilter = op ? `and(kind.eq.external,client_id.eq.${op.client_id})` : "";
  }
  const { data, error } = await supabase
    .from("persons")
    .select("id, name, kind, client_id")
    .is("archived_at", null)
    .or(externalFilter ? `kind.eq.internal,${externalFilter}` : "kind.eq.internal")
    .order("name", { ascending: true });
  if (error) throw new Error(`listTaskAssigneeOptions: ${error.message}`);
  return (data ?? []).map((p) => ({
    id: p.id,
    name: assigneeDisplayName(p),
    kind: p.kind,
    clientId: p.client_id,
  }));
}

export async function getExternalPersonsByClient(
  clientId: string,
): Promise<ExternalPersonItem[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("persons")
    .select("id, name, external_role")
    .eq("client_id", clientId)
    .eq("kind", "external")
    .is("archived_at", null)
    .order("name", { ascending: true });
  if (error) throw new Error(`getExternalPersonsByClient: ${error.message}`);
  if (!data) return [];
  const profile = await getProfile();
  const isAdmin = profile?.role === "admin";
  const contactMap = isAdmin
    ? await getPersonExternalContactsMap(data.map((p) => p.id))
    : new Map();
  return data.map((p) => ({
    id: p.id,
    name: p.name,
    email: isAdmin ? contactMap.get(p.id)?.email ?? null : null,
    externalRole: p.external_role ?? "",
  }));
}
