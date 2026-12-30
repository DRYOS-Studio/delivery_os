import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdmin, createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
import { googleOAuthScopeString } from "@/lib/google-calendar/config";
import {
  decryptCredentialSecret,
  encryptCredentialSecret,
} from "@/lib/vault/credential-crypto";

const PUBLIC_COLUMNS =
  "account_email, calendar_id, calendar_summary, token_expires_at, reconnect_required_at" as const;

export type GoogleCalendarConnectionPublic = {
  connected: boolean;
  accountEmail: string | null;
  calendarId: string | null;
  calendarSummary: string | null;
  tokenExpiresAt: string | null;
  reconnectRequiredAt: string | null;
};

export type GoogleCalendarTokens = {
  userId: string;
  accessToken: string;
  refreshToken: string;
  calendarId: string;
  tokenExpiresAt: string;
  accountEmail: string;
};

type ConnectionRow =
  Database["public"]["Tables"]["google_calendar_connections"]["Row"];

function decryptTokens(row: ConnectionRow): GoogleCalendarTokens {
  const accessToken = decryptCredentialSecret(
    row.access_token_ciphertext,
    row.access_token_key_version,
  );
  const refreshToken = decryptCredentialSecret(
    row.refresh_token_ciphertext,
    row.refresh_token_key_version,
  );
  return {
    userId: row.user_id,
    accessToken,
    refreshToken,
    calendarId: row.calendar_id,
    tokenExpiresAt: row.token_expires_at,
    accountEmail: row.account_email,
  };
}

/** Metadados da conexão do usuário logado (sem tokens). */
export async function getGoogleCalendarConnectionPublicForCurrentUser(): Promise<GoogleCalendarConnectionPublic> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("google_calendar_connections")
    .select(PUBLIC_COLUMNS)
    .maybeSingle();
  if (error || !data) {
    return {
      connected: false,
      accountEmail: null,
      calendarId: null,
      calendarSummary: null,
      tokenExpiresAt: null,
      reconnectRequiredAt: null,
    };
  }
  return {
    connected: true,
    accountEmail: data.account_email,
    calendarId: data.calendar_id,
    calendarSummary: data.calendar_summary,
    tokenExpiresAt: data.token_expires_at,
    reconnectRequiredAt: data.reconnect_required_at,
  };
}

/** Tokens do usuário logado (RLS). Uso: agenda Home e APIs autenticadas como ele. */
export async function loadGoogleCalendarTokensForCurrentUser(): Promise<GoogleCalendarTokens | null> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("google_calendar_connections")
    .select("*")
    .maybeSingle();
  if (error || !data) return null;
  try {
    return decryptTokens(data);
  } catch {
    return null;
  }
}

/**
 * Tokens do criador da reunião — só para sync server-side (não lista agenda de terceiros).
 * Usa service role apenas para ler ciphertext por user_id; nunca expõe ao client.
 */
export async function loadGoogleCalendarTokensForUserId(
  userId: string,
): Promise<GoogleCalendarTokens | null> {
  const admin = createAdmin();
  const { data, error } = await admin
    .from("google_calendar_connections")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  try {
    return decryptTokens(data);
  } catch {
    return null;
  }
}

export async function upsertGoogleCalendarConnectionForUser(input: {
  userId: string;
  accountEmail: string;
  accessToken: string;
  refreshToken: string;
  expiresAtIso: string;
  calendarId?: string;
  calendarSummary?: string | null;
}): Promise<void> {
  const accessEnc = encryptCredentialSecret(input.accessToken);
  const refreshEnc = encryptCredentialSecret(input.refreshToken);
  const supabase = await createServer();
  const { error } = await supabase.from("google_calendar_connections").upsert(
    {
      user_id: input.userId,
      account_email: input.accountEmail,
      calendar_id: input.calendarId ?? "primary",
      calendar_summary: input.calendarSummary ?? null,
      access_token_ciphertext: accessEnc.ciphertext,
      access_token_key_version: accessEnc.keyVersion,
      refresh_token_ciphertext: refreshEnc.ciphertext,
      refresh_token_key_version: refreshEnc.keyVersion,
      token_expires_at: input.expiresAtIso,
      scopes: googleOAuthScopeString(),
      reconnect_required_at: null,
    },
    { onConflict: "user_id" },
  );
  if (error) throw new Error(`upsertGoogleCalendarConnectionForUser: ${error.message}`);
}

export async function updateGoogleCalendarAccessTokenForUser(input: {
  userId: string;
  accessToken: string;
  expiresAtIso: string;
}): Promise<void> {
  const enc = encryptCredentialSecret(input.accessToken);
  const supabase = await createServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user || auth.user.id !== input.userId) {
    const admin = createAdmin();
    const { error } = await admin
      .from("google_calendar_connections")
      .update({
        access_token_ciphertext: enc.ciphertext,
        access_token_key_version: enc.keyVersion,
        token_expires_at: input.expiresAtIso,
      })
      .eq("user_id", input.userId);
    if (error) throw new Error(`updateGoogleCalendarAccessTokenForUser: ${error.message}`);
    return;
  }
  const { error } = await supabase
    .from("google_calendar_connections")
    .update({
      access_token_ciphertext: enc.ciphertext,
      access_token_key_version: enc.keyVersion,
      token_expires_at: input.expiresAtIso,
    })
    .eq("user_id", input.userId);
  if (error) throw new Error(`updateGoogleCalendarAccessTokenForUser: ${error.message}`);
}

export async function setGoogleCalendarTargetForCurrentUser(input: {
  calendarId: string;
  calendarSummary: string | null;
}): Promise<void> {
  const supabase = await createServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("setGoogleCalendarTargetForCurrentUser: sem sessão");
  const { error } = await supabase
    .from("google_calendar_connections")
    .update({
      calendar_id: input.calendarId,
      calendar_summary: input.calendarSummary,
    })
    .eq("user_id", user.id);
  if (error) throw new Error(`setGoogleCalendarTargetForCurrentUser: ${error.message}`);
}

export async function deleteGoogleCalendarConnectionForCurrentUser(): Promise<GoogleCalendarTokens | null> {
  const tokens = await loadGoogleCalendarTokensForCurrentUser();
  const supabase = await createServer();
  const { error } = await supabase
    .from("google_calendar_connections")
    .delete()
    .neq("user_id", "00000000-0000-0000-0000-000000000000");
  if (error) throw new Error(`deleteGoogleCalendarConnectionForCurrentUser: ${error.message}`);
  return tokens;
}

/** Testa se o cliente consegue ler linha de outro user_id (deve falhar via RLS). */
export async function tryLoadOtherUserConnectionPublic(
  supabase: SupabaseClient<Database>,
  otherUserId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("google_calendar_connections")
    .select(PUBLIC_COLUMNS)
    .eq("user_id", otherUserId)
    .maybeSingle();
  if (error) return false;
  return data !== null;
}