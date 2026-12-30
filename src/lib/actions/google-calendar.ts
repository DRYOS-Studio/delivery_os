"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, err, ok } from "@/lib/actions/_types";
import { requireUserAction } from "@/lib/auth/server";
import {
  deleteGoogleCalendarConnectionForCurrentUser,
  getGoogleCalendarConnectionPublicForCurrentUser,
  loadGoogleCalendarTokensForCurrentUser,
  setGoogleCalendarTargetForCurrentUser,
} from "@/lib/db/queries/google-calendar-integration";
import { GoogleCalendarApiClient } from "@/lib/google-calendar/api-client";
import { googleOAuthConfigured } from "@/lib/google-calendar/config";
import { revokeGoogleOAuthToken } from "@/lib/google-calendar/oauth";
import { getValidGoogleCalendarAccessTokenForCurrentUser } from "@/lib/google-calendar/token-access";

export async function disconnectGoogleCalendarAction(): Promise<
  ActionResult<true>
> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  try {
    const tokens = await loadGoogleCalendarTokensForCurrentUser();
    if (tokens?.refreshToken) {
      await revokeGoogleOAuthToken(tokens.refreshToken);
    } else if (tokens?.accessToken) {
      await revokeGoogleOAuthToken(tokens.accessToken);
    }
    await deleteGoogleCalendarConnectionForCurrentUser();
    revalidatePath("/profile");
    return ok(true);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Falha ao desconectar.";
    return err(message, "state_conflict");
  }
}

export async function setGoogleCalendarIdAction(
  calendarId: string,
  calendarSummary: string | null,
): Promise<ActionResult<true>> {
  const auth = await requireUserAction();
  if (!auth.ok) return auth;
  const id = calendarId.trim();
  if (!id) return err("Selecione um calendário.", "validation_failed");
  try {
    await setGoogleCalendarTargetForCurrentUser({
      calendarId: id,
      calendarSummary,
    });
    revalidatePath("/profile");
    return ok(true);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Falha ao salvar calendário.";
    return err(message, "db_error");
  }
}

export async function listGoogleCalendarsForUserAction(): Promise<
  ActionResult<{ id: string; summary: string; primary?: boolean }[]>
> {
  const auth = await requireUserAction();
  if (!auth.ok) return auth;
  if (!googleOAuthConfigured()) {
    return err("Google OAuth não configurado no ambiente.", "state_conflict");
  }
  const connection = await getGoogleCalendarConnectionPublicForCurrentUser();
  if (!connection.connected) {
    return err("Conecte uma conta Google antes.", "state_conflict");
  }
  try {
    const tokenAuth = await getValidGoogleCalendarAccessTokenForCurrentUser();
    if (!tokenAuth) {
      return err("Tokens indisponíveis.", "state_conflict");
    }
    const client = new GoogleCalendarApiClient(
      tokenAuth.accessToken,
      tokenAuth.calendarId,
    );
    const calendars = await client.listCalendars();
    return ok(calendars);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Falha ao listar calendários.";
    return err(message, "db_error");
  }
}

export async function getGoogleCalendarProfileStatusAction(): Promise<
  ActionResult<{
    configured: boolean;
    connection: Awaited<
      ReturnType<typeof getGoogleCalendarConnectionPublicForCurrentUser>
    >;
    hasRefreshToken: boolean;
  }>
> {
  const auth = await requireUserAction();
  if (!auth.ok) return auth;
  const connection = await getGoogleCalendarConnectionPublicForCurrentUser();
  const tokens = await loadGoogleCalendarTokensForCurrentUser();
  return ok({
    configured: googleOAuthConfigured(),
    connection,
    hasRefreshToken: Boolean(tokens?.refreshToken),
  });
}