import type {
  ClientOutput,
  ClientUpdateMcpPatch,
} from "@/lib/validators/client";
import type { Database } from "@/lib/db/types";

export type ClientPublicRow = Database["public"]["Tables"]["clients"]["Row"];
export type ClientSensitiveRow =
  Database["public"]["Tables"]["client_sensitive_contacts"]["Row"];

export type ClientDetail = ClientPublicRow &
  Omit<
    ClientSensitiveRow,
    "client_id" | "created_at" | "updated_at"
  >;

export const CLIENT_PUBLIC_COLUMNS =
  "id, name, slug, notes, legal_name, medical_specialty, trade_name, person_type, profession, marital_status, legal_representative_name, legal_representative_role, legal_representative_marital_status, journey_status, created_at, updated_at, archived_at" as const;

const SENSITIVE_KEYS = [
  "cnpj",
  "cpf",
  "inscricao_estadual",
  "formal_email",
  "primary_contact_name",
  "primary_contact_email",
  "primary_contact_phone",
  "focal_point_name",
  "focal_point_email",
  "focal_point_phone",
  "financial_contact_name",
  "financial_contact_email",
  "financial_contact_phone",
  "legal_representative_cpf",
  "legal_representative_email",
  "address_street",
  "address_number",
  "address_complement",
  "address_district",
  "address_city",
  "address_state",
  "address_zip",
] as const;

export function splitClientFormPayload(data: ClientOutput): {
  public: Database["public"]["Tables"]["clients"]["Insert"];
  sensitive: Omit<
    Database["public"]["Tables"]["client_sensitive_contacts"]["Insert"],
    "client_id"
  >;
} {
  const publicRow: Database["public"]["Tables"]["clients"]["Insert"] = {
    name: data.name,
    slug: data.slug,
    notes: data.notes ?? null,
    legal_name: data.legal_name ?? null,
    medical_specialty: data.medical_specialty ?? null,
  };
  const sensitive: Omit<
    Database["public"]["Tables"]["client_sensitive_contacts"]["Insert"],
    "client_id"
  > = {
    cnpj: data.cnpj ?? null,
    inscricao_estadual: data.inscricao_estadual ?? null,
    primary_contact_name: data.primary_contact_name ?? null,
    primary_contact_email: data.primary_contact_email ?? null,
    primary_contact_phone: data.primary_contact_phone ?? null,
    address_street: data.address_street ?? null,
    address_number: data.address_number ?? null,
    address_complement: data.address_complement ?? null,
    address_district: data.address_district ?? null,
    address_city: data.address_city ?? null,
    address_state: data.address_state ?? null,
    address_zip: data.address_zip ?? null,
    cpf: null,
    formal_email: null,
    focal_point_name: null,
    focal_point_email: null,
    focal_point_phone: null,
    financial_contact_name: null,
    financial_contact_email: null,
    financial_contact_phone: null,
    legal_representative_cpf: null,
    legal_representative_email: null,
  };
  return { public: publicRow, sensitive };
}

export function mergeClientRows(
  pub: ClientPublicRow,
  sensitive: ClientSensitiveRow | null,
): ClientDetail {
  if (!sensitive) {
    const empty = Object.fromEntries(
      SENSITIVE_KEYS.map((k) => [k, null]),
    ) as Pick<ClientDetail, (typeof SENSITIVE_KEYS)[number]>;
    return { ...pub, ...empty };
  }
  const { client_id: _cid, created_at: _c, updated_at: _u, ...rest } = sensitive;
  void _cid;
  void _c;
  void _u;
  return { ...pub, ...rest };
}

/** Form/MCP output a partir do detalhe persistido (inclui contatos sensíveis quando admin). */
export function clientDetailToClientOutput(client: ClientDetail): ClientOutput {
  return {
    name: client.name,
    slug: client.slug,
    notes: client.notes ?? undefined,
    legal_name: client.legal_name ?? undefined,
    medical_specialty: client.medical_specialty ?? undefined,
    cnpj: client.cnpj ?? undefined,
    inscricao_estadual: client.inscricao_estadual ?? undefined,
    primary_contact_name: client.primary_contact_name ?? undefined,
    primary_contact_email: client.primary_contact_email ?? undefined,
    primary_contact_phone: client.primary_contact_phone ?? undefined,
    address_street: client.address_street ?? undefined,
    address_number: client.address_number ?? undefined,
    address_complement: client.address_complement ?? undefined,
    address_district: client.address_district ?? undefined,
    address_city: client.address_city ?? undefined,
    address_state: client.address_state ?? undefined,
    address_zip: client.address_zip ?? undefined,
  };
}

/** Une patch parcial ao estado atual (campos omitidos no patch não alteram). */
export function mergeClientMcpUpdatePatch(
  current: ClientDetail,
  patch: ClientUpdateMcpPatch,
): ClientOutput {
  const base = clientDetailToClientOutput(current);
  return {
    ...base,
    ...patch,
    name: patch.name ?? base.name,
    slug: patch.slug ?? base.slug,
  };
}

export type ClientInsertFromRegistration =
  Database["public"]["Tables"]["clients"]["Insert"] &
    Omit<
      Database["public"]["Tables"]["client_sensitive_contacts"]["Insert"],
      "client_id" | "created_at" | "updated_at"
    >;

export function splitRegistrationClientPayload(
  payload: ClientInsertFromRegistration,
): {
  public: Database["public"]["Tables"]["clients"]["Insert"];
  sensitive: Omit<
    Database["public"]["Tables"]["client_sensitive_contacts"]["Insert"],
    "client_id"
  >;
} {
  const {
    cnpj,
    cpf,
    inscricao_estadual,
    formal_email,
    primary_contact_name,
    primary_contact_email,
    primary_contact_phone,
    focal_point_name,
    focal_point_email,
    focal_point_phone,
    financial_contact_name,
    financial_contact_email,
    financial_contact_phone,
    legal_representative_cpf,
    legal_representative_email,
    address_street,
    address_number,
    address_complement,
    address_district,
    address_city,
    address_state,
    address_zip,
    ...publicFields
  } = payload;
  return {
    public: publicFields,
    sensitive: {
      cnpj: cnpj ?? null,
      cpf: cpf ?? null,
      inscricao_estadual: inscricao_estadual ?? null,
      formal_email: formal_email ?? null,
      primary_contact_name: primary_contact_name ?? null,
      primary_contact_email: primary_contact_email ?? null,
      primary_contact_phone: primary_contact_phone ?? null,
      focal_point_name: focal_point_name ?? null,
      focal_point_email: focal_point_email ?? null,
      focal_point_phone: focal_point_phone ?? null,
      financial_contact_name: financial_contact_name ?? null,
      financial_contact_email: financial_contact_email ?? null,
      financial_contact_phone: financial_contact_phone ?? null,
      legal_representative_cpf: legal_representative_cpf ?? null,
      legal_representative_email: legal_representative_email ?? null,
      address_street: address_street ?? null,
      address_number: address_number ?? null,
      address_complement: address_complement ?? null,
      address_district: address_district ?? null,
      address_city: address_city ?? null,
      address_state: address_state ?? null,
      address_zip: address_zip ?? null,
    },
  };
}