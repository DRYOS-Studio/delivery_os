"use server";

import {
  type ActionResult,
  dbErr,
  err,
  ok,
  rpcErr,
} from "@/lib/actions/_types";
import {
  getProfile,
  requireAdminAction,
  requireUserAction,
} from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import { splitClientFormPayload } from "@/lib/db/client-payload";
import {
  mergeClientSensitiveContacts,
  upsertClientSensitiveContacts,
} from "@/lib/db/queries/client-sensitive-contacts";
import { clientHasActiveOperations, getClient } from "@/lib/db/queries/clients";
import { clientSchema, type ClientOutput } from "@/lib/validators/client";

type PostgresError = { code?: string; message: string };

function isUniqueViolation(error: PostgresError): boolean {
  return error.code === "23505";
}

function stripDigits(raw: string | null): string {
  return (raw ?? "").replace(/\D/g, "");
}

function get(formData: FormData, key: string): string {
  return (formData.get(key) as string | null) ?? "";
}

function formDataToClientInput(formData: FormData, includeExtendedContacts: boolean) {
  const cnpjRaw = stripDigits(formData.get("cnpj") as string | null);
  const zipRaw = stripDigits(formData.get("address_zip") as string | null);
  const stateRaw = get(formData, "address_state").trim().toUpperCase();
  const cpfRaw = stripDigits(formData.get("cpf") as string | null);
  const legalRepCpfRaw = stripDigits(
    formData.get("legal_representative_cpf") as string | null,
  );
  const base = {
    name: get(formData, "name"),
    slug: get(formData, "slug"),
    notes: get(formData, "notes"),
    legal_name: get(formData, "legal_name"),
    medical_specialty: get(formData, "medical_specialty"),
    cnpj: cnpjRaw,
    inscricao_estadual: get(formData, "inscricao_estadual"),
    primary_contact_name: get(formData, "primary_contact_name"),
    primary_contact_email: get(formData, "primary_contact_email"),
    primary_contact_phone: get(formData, "primary_contact_phone"),
    address_street: get(formData, "address_street"),
    address_number: get(formData, "address_number"),
    address_complement: get(formData, "address_complement"),
    address_district: get(formData, "address_district"),
    address_city: get(formData, "address_city"),
    address_state: stateRaw,
    address_zip: zipRaw,
  };
  if (!includeExtendedContacts) return base;
  return {
    ...base,
    cpf: cpfRaw,
    formal_email: get(formData, "formal_email"),
    focal_point_name: get(formData, "focal_point_name"),
    focal_point_email: get(formData, "focal_point_email"),
    focal_point_phone: get(formData, "focal_point_phone"),
    financial_contact_name: get(formData, "financial_contact_name"),
    financial_contact_email: get(formData, "financial_contact_email"),
    financial_contact_phone: get(formData, "financial_contact_phone"),
    legal_representative_cpf: legalRepCpfRaw,
    legal_representative_email: get(formData, "legal_representative_email"),
  };
}

export async function createClientAction(
  formData: FormData,
): Promise<ActionResult<{ id: string; slug: string }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;

  const adminGuard = await requireAdminAction();
  if (!adminGuard.ok) return adminGuard;

  const parsed = clientSchema.safeParse(formDataToClientInput(formData, true));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const message = first?.message ?? "Dados inválidos.";
    const field = (first?.path[0] as string | undefined) ?? "validation";
    return err(message, `validation_${field}`);
  }

  const { public: publicRow, sensitive } = splitClientFormPayload(parsed.data);
  const supabase = await createServer();
  const { data, error: dbError } = await supabase
    .from("clients")
    .insert(publicRow)
    .select("id, slug")
    .single();

  if (dbError) {
    if (isUniqueViolation(dbError as PostgresError)) {
      return err("Já existe Cliente com esse slug.", "slug_taken");
    }
    return dbErr(dbError, "createClientAction");
  }
  if (!data) return err("Falha inesperada ao criar Cliente.", "no_data");

  try {
    await mergeClientSensitiveContacts(data.id, sensitive);
  } catch (e) {
    await supabase.from("clients").delete().eq("id", data.id);
    const message = e instanceof Error ? e.message : "Falha ao salvar contatos.";
    return err(message, "db_error");
  }

  return ok({ id: data.id, slug: data.slug });
}

export async function updateClientAction(
  id: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;
  const adminGuard = await requireAdminAction();
  if (!adminGuard.ok) return adminGuard;

  const current = await getClient(id);
  if (!current) return err("Cliente não encontrado.", "not_found");

  const parsed = clientSchema.safeParse(formDataToClientInput(formData, true));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const message = first?.message ?? "Dados inválidos.";
    const field = (first?.path[0] as string | undefined) ?? "validation";
    return err(message, `validation_${field}`);
  }

  if (parsed.data.slug !== current.slug) {
    const hasOps = await clientHasActiveOperations(id);
    if (hasOps) {
      const profile = await getProfile();
      if (profile?.role !== "admin") {
        return err(
          "Cliente tem Operações ativas; slug não pode mudar.",
          "slug_locked",
        );
      }
    }
  }

  const { public: publicRow, sensitive } = splitClientFormPayload(parsed.data);
  const supabase = await createServer();
  const { error: dbError } = await supabase
    .from("clients")
    .update(publicRow)
    .eq("id", id);

  if (dbError) {
    if (isUniqueViolation(dbError as PostgresError)) {
      return err("Já existe Cliente com esse slug.", "slug_taken");
    }
    return dbErr(dbError, "updateClientAction");
  }

  try {
    await mergeClientSensitiveContacts(id, sensitive);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Falha ao salvar contatos.";
    return err(message, "db_error");
  }

  return ok({ id });
}

export async function archiveClientAction(
  id: string,
): Promise<ActionResult<undefined>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;
  const adminGuard = await requireAdminAction();
  if (!adminGuard.ok) return adminGuard;

  // Guard semântico continua (a UI precisa do motivo antes de habilitar o botão), mas
  // a função SQL o repete e é ela quem manda: aborta a transação inteira se alguma
  // Operação não estiver encerrada, em vez de "pular" a não-terminal.
  const hasOps = await clientHasActiveOperations(id);
  if (hasOps) {
    return err(
      "Cliente tem Operações ativas. Encerre-as antes.",
      "has_active_operations",
    );
  }

  const supabase = await createServer();
  const { error: dbError } = await supabase.rpc("archive_client_cascade", {
    p_client_id: id,
  });

  if (dbError) return rpcErr(dbError, "archiveClientAction");
  return ok(undefined);
}

export async function restoreClientAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const userResult = await requireUserAction();
  if (!userResult.ok) return userResult;
  const adminGuard = await requireAdminAction();
  if (!adminGuard.ok) return adminGuard;

  // Escrita única (Cliente não tem pai) — action basta, sem RPC.
  const supabase = await createServer();
  const { error: dbError } = await supabase
    .from("clients")
    .update({ archived_at: null })
    .eq("id", id);

  if (dbError) return dbErr(dbError, "restoreClientAction");
  return ok({ id });
}
