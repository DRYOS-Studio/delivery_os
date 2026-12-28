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
  "id, name, slug, notes, legal_name, medical_specialty, trade_name, person_type, profession, marital_status, legal_representative_name, legal_representative_role, legal_representative_marital_status, journey_status, onboarding_d0, intake_hold_reason, intake_held_at, created_at, updated_at, archived_at" as const;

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

type SensitiveInsert = Omit<
  Database["public"]["Tables"]["client_sensitive_contacts"]["Insert"],
  "client_id"
>;

/** Chaves sensíveis presentes no payload — omite campos que o formulário/MCP não enviou. */
export type ClientSensitivePatch = Partial<SensitiveInsert>;

const FORM_SENSITIVE_MAP: Array<{
  form: keyof ClientOutput;
  column: keyof SensitiveInsert;
}> = [
  { form: "cnpj", column: "cnpj" },
  { form: "cpf", column: "cpf" },
  { form: "inscricao_estadual", column: "inscricao_estadual" },
  { form: "formal_email", column: "formal_email" },
  { form: "primary_contact_name", column: "primary_contact_name" },
  { form: "primary_contact_email", column: "primary_contact_email" },
  { form: "primary_contact_phone", column: "primary_contact_phone" },
  { form: "focal_point_name", column: "focal_point_name" },
  { form: "focal_point_email", column: "focal_point_email" },
  { form: "focal_point_phone", column: "focal_point_phone" },
  { form: "financial_contact_name", column: "financial_contact_name" },
  { form: "financial_contact_email", column: "financial_contact_email" },
  { form: "financial_contact_phone", column: "financial_contact_phone" },
  { form: "legal_representative_cpf", column: "legal_representative_cpf" },
  { form: "legal_representative_email", column: "legal_representative_email" },
  { form: "address_street", column: "address_street" },
  { form: "address_number", column: "address_number" },
  { form: "address_complement", column: "address_complement" },
  { form: "address_district", column: "address_district" },
  { form: "address_city", column: "address_city" },
  { form: "address_state", column: "address_state" },
  { form: "address_zip", column: "address_zip" },
];

/** Monta patch sensível só com chaves explicitamente presentes em `data`. */
export function clientSensitivePatchFromOutput(
  data: ClientOutput,
): ClientSensitivePatch {
  const sensitive: ClientSensitivePatch = {};
  for (const { form, column } of FORM_SENSITIVE_MAP) {
    if (data[form] !== undefined) {
      sensitive[column] = (data[form] ?? null) as never;
    }
  }
  return sensitive;
}

export function splitClientFormPayload(data: ClientOutput): {
  public: Database["public"]["Tables"]["clients"]["Insert"];
  sensitive: ClientSensitivePatch;
} {
  const publicRow: Database["public"]["Tables"]["clients"]["Insert"] = {
    name: data.name,
    slug: data.slug,
    notes: data.notes ?? null,
    legal_name: data.legal_name ?? null,
    medical_specialty: data.medical_specialty ?? null,
  };
  return { public: publicRow, sensitive: clientSensitivePatchFromOutput(data) };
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
    cpf: client.cpf ?? undefined,
    inscricao_estadual: client.inscricao_estadual ?? undefined,
    formal_email: client.formal_email ?? undefined,
    primary_contact_name: client.primary_contact_name ?? undefined,
    primary_contact_email: client.primary_contact_email ?? undefined,
    primary_contact_phone: client.primary_contact_phone ?? undefined,
    focal_point_name: client.focal_point_name ?? undefined,
    focal_point_email: client.focal_point_email ?? undefined,
    focal_point_phone: client.focal_point_phone ?? undefined,
    financial_contact_name: client.financial_contact_name ?? undefined,
    financial_contact_email: client.financial_contact_email ?? undefined,
    financial_contact_phone: client.financial_contact_phone ?? undefined,
    legal_representative_cpf: client.legal_representative_cpf ?? undefined,
    legal_representative_email: client.legal_representative_email ?? undefined,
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