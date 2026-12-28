import { timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

type Db = SupabaseClient<Database>;

export type AsaasPaymentPayload = {
  id?: string;
  externalReference?: string | null;
  value?: number;
  netValue?: number;
  paymentDate?: string | null;
  confirmedDate?: string | null;
  creditDate?: string | null;
  estimatedCreditDate?: string | null;
  status?: string;
};

export type AsaasWebhookBody = {
  id?: string;
  event?: string;
  payment?: AsaasPaymentPayload;
};

export function validateAsaasAccessToken(
  headerValue: string | null,
  expected: string | undefined,
): boolean {
  if (!expected || expected.length === 0) return false;
  if (!headerValue) return false;
  const a = Buffer.from(headerValue, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function calendarFrom(value: string | null | undefined): string | null {
  if (!value) return null;
  return value.length >= 10 ? value.slice(0, 10) : null;
}

export type ProcessAsaasWebhookResult =
  | { httpStatus: 200; duplicate: boolean }
  | { httpStatus: 401 | 500; error: string };

export async function processAsaasWebhook(
  body: AsaasWebhookBody,
  supabase: Db,
): Promise<ProcessAsaasWebhookResult> {
  const eventId = body.id;
  const eventType = body.event;
  if (!eventId || !eventType) {
    return { httpStatus: 500, error: "Payload inválido." };
  }

  const { data: existing } = await supabase
    .from("asaas_webhook_events")
    .select("id")
    .eq("event_id", eventId)
    .maybeSingle();
  if (existing) {
    return { httpStatus: 200, duplicate: true };
  }

  const payment = body.payment;
  const asaasPaymentId = payment?.id ?? null;

  const logBase = {
    event_id: eventId,
    event_type: eventType,
    asaas_payment_id: asaasPaymentId,
    payload: body as Database["public"]["Tables"]["asaas_webhook_events"]["Insert"]["payload"],
  };

  if (
    eventType !== "PAYMENT_RECEIVED" &&
    eventType !== "PAYMENT_CONFIRMED" &&
    eventType !== "PAYMENT_OVERDUE" &&
    eventType !== "PAYMENT_REFUNDED"
  ) {
    await supabase.from("asaas_webhook_events").insert({
      ...logBase,
      status: "ignored",
      processed_at: new Date().toISOString(),
    });
    return { httpStatus: 200, duplicate: false };
  }

  try {
    const chargeId = await resolveChargeId(supabase, payment);
    let clientChargeId: string | null = chargeId;

    if (
      (eventType === "PAYMENT_RECEIVED" ||
        eventType === "PAYMENT_CONFIRMED") &&
      chargeId &&
      payment
    ) {
      await applyPaymentToCharge(supabase, chargeId, payment);
    } else if (
      (eventType === "PAYMENT_OVERDUE" ||
        eventType === "PAYMENT_REFUNDED") &&
      chargeId
    ) {
      const nextStatus =
        eventType === "PAYMENT_OVERDUE" ? "atrasada" : "cancelada";
      const { data: ch } = await supabase
        .from("client_charges")
        .select("status, paid_amount")
        .eq("id", chargeId)
        .maybeSingle();
      if (
        ch &&
        ch.status !== "paga" &&
        (ch.paid_amount === null || Number(ch.paid_amount) <= 0)
      ) {
        await supabase
          .from("client_charges")
          .update({ status: nextStatus })
          .eq("id", chargeId);
      }
    }

    await supabase.from("asaas_webhook_events").insert({
      ...logBase,
      client_charge_id: clientChargeId,
      status: "processed",
      processed_at: new Date().toISOString(),
    });
    return { httpStatus: 200, duplicate: false };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erro ao processar.";
    await supabase.from("asaas_webhook_events").insert({
      ...logBase,
      status: "error",
      error_message: message,
      processed_at: new Date().toISOString(),
    });
    return { httpStatus: 500, error: message };
  }
}

async function resolveChargeId(
  supabase: Db,
  payment: AsaasPaymentPayload | undefined,
): Promise<string | null> {
  if (!payment) return null;
  if (payment.id) {
    const { data } = await supabase
      .from("client_charges")
      .select("id")
      .eq("asaas_payment_id", payment.id)
      .maybeSingle();
    if (data?.id) return data.id;
  }
  const ref = payment.externalReference?.trim();
  if (ref && /^[0-9a-f-]{36}$/i.test(ref)) {
    const { data } = await supabase
      .from("client_charges")
      .select("id")
      .eq("id", ref)
      .maybeSingle();
    if (data?.id) return data.id;
  }
  return null;
}

async function applyPaymentToCharge(
  supabase: Db,
  chargeId: string,
  payment: AsaasPaymentPayload,
): Promise<void> {
  const { data: ch, error } = await supabase
    .from("client_charges")
    .select(
      "status, paid_amount, paid_at, gateway_fee, net_received, settled_at, asaas_payment_id",
    )
    .eq("id", chargeId)
    .single();
  if (error || !ch) throw new Error("Cobrança não encontrada.");

  const value = Number(payment.value ?? 0);
  const netValue =
    payment.netValue === null || payment.netValue === undefined
      ? null
      : Number(payment.netValue);
  const paidAt =
    calendarFrom(payment.paymentDate) ??
    calendarFrom(payment.confirmedDate) ??
    calendarFrom(new Date().toISOString());
  const settledAt =
    calendarFrom(payment.creditDate) ??
    calendarFrom(payment.estimatedCreditDate) ??
    paidAt;
  const gatewayFee =
    netValue !== null && value > 0
      ? Math.max(0, Math.round((value - netValue) * 100) / 100)
      : null;
  const netReceived = netValue;

  const alreadyPaid =
    ch.status === "paga" && ch.paid_amount !== null && Number(ch.paid_amount) > 0;

  const patch: Database["public"]["Tables"]["client_charges"]["Update"] = {
    asaas_payment_id: payment.id ?? ch.asaas_payment_id,
  };

  if (alreadyPaid) {
    if (gatewayFee !== null && ch.gateway_fee === null) {
      patch.gateway_fee = gatewayFee;
    }
    if (netReceived !== null && ch.net_received === null) {
      patch.net_received = netReceived;
    }
    if (settledAt && !ch.settled_at) {
      patch.settled_at = settledAt;
    }
  } else {
    patch.status = "paga";
    patch.paid_at = paidAt;
    patch.paid_amount = value > 0 ? value : netReceived;
    patch.gateway_fee = gatewayFee;
    patch.net_received = netReceived ?? value;
    patch.settled_at = settledAt;
    patch.payment_method = "asaas";
  }

  const { error: updErr } = await supabase
    .from("client_charges")
    .update(patch)
    .eq("id", chargeId);
  if (updErr) throw new Error(updErr.message);
}