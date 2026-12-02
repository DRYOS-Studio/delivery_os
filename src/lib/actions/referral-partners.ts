"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, dbErr, err, ok } from "@/lib/actions/_types";
import { requireAdminAction } from "@/lib/auth/server";
import { createServiceRole } from "@/lib/db/service-role";
import {
  invitePartnerFormSchema,
  partnerPayoutFormSchema,
  partnerReferralFormSchema,
  referralPartnerFormSchema,
  updateReferralPartnerFormSchema,
} from "@/lib/validators/referral-partner";
import { evaluatePartnerPortalInvite } from "@/lib/actions/partner-portal-invite-guard";
import { isDuplicateUserError } from "@/lib/utils/supabase-auth-errors";

async function findUserIdByEmail(
  service: ReturnType<typeof createServiceRole>,
  emailNorm: string,
): Promise<string | null> {
  const target = emailNorm.toLowerCase();
  for (let page = 1; page <= 25; page++) {
    const { data, error } = await service.auth.admin.listUsers({
      page,
      perPage: 1000,
    });
    if (error) return null;
    const users = data.users ?? [];
    const hit = users.find((u) => (u.email ?? "").toLowerCase() === target);
    if (hit) return hit.id;
    if (users.length < 1000) break;
  }
  return null;
}

export async function createReferralPartnerAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const guard = await requireAdminAction();
  if (!guard.ok) return guard;

  const parsed = referralPartnerFormSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    commission_payment_day: formData.get("commission_payment_day") ?? undefined,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.", "validation_failed");
  }

  const { createServer } = await import("@/lib/db/client");
  const db = await createServer();
  const { data, error } = await db
    .from("referral_partners")
    .insert({
      name: parsed.data.name,
      email: parsed.data.email || null,
      notes: parsed.data.notes || null,
      commission_payment_day: parsed.data.commission_payment_day ?? null,
    })
    .select("id")
    .single();
  if (error) return dbErr(error, "createReferralPartner");
  revalidatePath("/admin/parceiros");
  return ok({ id: data.id });
}

export async function updateReferralPartnerAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const guard = await requireAdminAction();
  if (!guard.ok) return guard;

  const parsed = updateReferralPartnerFormSchema.safeParse({
    partner_id: String(formData.get("partner_id") ?? ""),
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    commission_payment_day: formData.get("commission_payment_day") ?? undefined,
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.", "validation_failed");
  }

  const { createServer } = await import("@/lib/db/client");
  const db = await createServer();
  const { data, error } = await db
    .from("referral_partners")
    .update({
      name: parsed.data.name,
      email: parsed.data.email || null,
      notes: parsed.data.notes || null,
      commission_payment_day: parsed.data.commission_payment_day ?? null,
    })
    .eq("id", parsed.data.partner_id)
    .is("archived_at", null)
    .select("id")
    .maybeSingle();
  if (error) return dbErr(error, "updateReferralPartner");
  if (!data) return err("Parceiro não encontrado.", "not_found");

  revalidatePath("/admin/parceiros");
  revalidatePath(`/admin/parceiros/${parsed.data.partner_id}`);
  return ok({ id: data.id });
}

export async function addPartnerReferralAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const guard = await requireAdminAction();
  if (!guard.ok) return guard;

  const parsed = partnerReferralFormSchema.safeParse({
    partner_id: String(formData.get("partner_id") ?? ""),
    client_id: String(formData.get("client_id") ?? ""),
    operation_id: String(formData.get("operation_id") ?? ""),
    notes: String(formData.get("notes") ?? ""),
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.", "validation_failed");
  }

  const { createServer } = await import("@/lib/db/client");
  const db = await createServer();
  const { data, error } = await db
    .from("partner_referrals")
    .insert({
      partner_id: parsed.data.partner_id,
      client_id: parsed.data.client_id,
      operation_id: parsed.data.operation_id ?? null,
      notes: parsed.data.notes || null,
      created_by: guard.data.user.id,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") {
      return err("Este cliente já está vinculado a este parceiro.", "state_conflict");
    }
    return dbErr(error, "addPartnerReferral");
  }
  revalidatePath(`/admin/parceiros/${parsed.data.partner_id}`);
  return ok({ id: data.id });
}

export async function invitePartnerPortalUserAction(
  formData: FormData,
): Promise<ActionResult<{ userId: string; mode: "invited" | "updated" }>> {
  const guard = await requireAdminAction();
  if (!guard.ok) return guard;

  const parsed = invitePartnerFormSchema.safeParse({
    partner_id: String(formData.get("partner_id") ?? ""),
    email: String(formData.get("email") ?? ""),
    name: String(formData.get("name") ?? ""),
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.", "validation_failed");
  }

  let service: ReturnType<typeof createServiceRole>;
  try {
    service = createServiceRole();
  } catch (e) {
    return err(
      e instanceof Error ? e.message : "Servidor sem chave service role.",
      "config_error",
    );
  }

  const { data: partner, error: pErr } = await service
    .from("referral_partners")
    .select("id, profile_id, name")
    .eq("id", parsed.data.partner_id)
    .is("archived_at", null)
    .maybeSingle();
  if (pErr) return dbErr(pErr, "invitePartner.partner");
  if (!partner) return err("Parceiro não encontrado.", "not_found");

  const emailNorm = parsed.data.email.toLowerCase();
  let userId = await findUserIdByEmail(service, emailNorm);
  let mode: "invited" | "updated" = "updated";

  if (!userId) {
    const inv = await service.auth.admin.inviteUserByEmail(parsed.data.email, {
      data: { full_name: parsed.data.name },
    });
    if (!inv.error && inv.data.user?.id) {
      userId = inv.data.user.id;
      mode = "invited";
    } else if (inv.error && !isDuplicateUserError(inv.error)) {
      return err(inv.error.message, "auth_invite_failed");
    } else {
      userId = await findUserIdByEmail(service, emailNorm);
    }
  }

  if (!userId) {
    return err("Não foi possível criar ou localizar o usuário.", "auth_lookup_failed");
  }

  const { data: existingProfile, error: readProfErr } = await service
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (readProfErr) return dbErr(readProfErr, "invitePartner.profileRead");

  const { data: linkedPartnerRow, error: linkedErr } = await service
    .from("referral_partners")
    .select("id")
    .eq("profile_id", userId)
    .is("archived_at", null)
    .maybeSingle();
  if (linkedErr) return dbErr(linkedErr, "invitePartner.linkedPartner");

  const inviteGuard = evaluatePartnerPortalInvite({
    existingRole: existingProfile?.role ?? null,
    userLinkedPartnerId: linkedPartnerRow?.id ?? null,
    targetPartnerId: parsed.data.partner_id,
  });
  if (!inviteGuard.ok) {
    return err(inviteGuard.error, inviteGuard.code);
  }

  const { error: profErr } = await service.from("profiles").upsert(
    {
      id: userId,
      name: parsed.data.name,
      role: "partner",
      person_id: null,
    },
    { onConflict: "id" },
  );
  if (profErr) return dbErr(profErr, "invitePartner.profile");

  const { error: linkErr } = await service
    .from("referral_partners")
    .update({ profile_id: userId, email: parsed.data.email })
    .eq("id", parsed.data.partner_id);
  if (linkErr) return dbErr(linkErr, "invitePartner.link");

  if (inviteGuard.clearOperationMembers) {
    await service.from("operation_members").delete().eq("profile_id", userId);
  }

  revalidatePath(`/admin/parceiros/${parsed.data.partner_id}`);
  return ok({ userId, mode });
}

export async function recordPartnerPayoutAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const guard = await requireAdminAction();
  if (!guard.ok) return guard;

  const parsed = partnerPayoutFormSchema.safeParse({
    partner_id: String(formData.get("partner_id") ?? ""),
    client_id: String(formData.get("client_id") ?? ""),
    competence: String(formData.get("competence") ?? ""),
    amount: formData.get("amount"),
    paid_on: String(formData.get("paid_on") ?? ""),
    notes: String(formData.get("notes") ?? ""),
  });
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.", "validation_failed");
  }

  const { createServer } = await import("@/lib/db/client");
  const db = await createServer();
  const { data, error } = await db
    .from("partner_commission_payouts")
    .insert({
      partner_id: parsed.data.partner_id,
      client_id: parsed.data.client_id ?? null,
      competence: parsed.data.competence,
      amount: parsed.data.amount,
      paid_on: parsed.data.paid_on,
      notes: parsed.data.notes || null,
      created_by: guard.data.user.id,
    })
    .select("id")
    .single();
  if (error) return dbErr(error, "recordPartnerPayout");
  revalidatePath(`/admin/parceiros/${parsed.data.partner_id}`);
  return ok({ id: data.id });
}