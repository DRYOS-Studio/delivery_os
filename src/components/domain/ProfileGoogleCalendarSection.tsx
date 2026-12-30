"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  disconnectGoogleCalendarAction,
  listGoogleCalendarsForUserAction,
  setGoogleCalendarIdAction,
} from "@/lib/actions/google-calendar";
import type { GoogleCalendarConnectionPublic } from "@/lib/db/queries/google-calendar-integration";

type Props = {
  configured: boolean;
  connection: GoogleCalendarConnectionPublic;
};

export function ProfileGoogleCalendarSection({
  configured,
  connection,
}: Props): React.JSX.Element {
  const router = useRouter();
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [calendars, setCalendars] = useState<
    { id: string; summary: string; primary?: boolean }[]
  >([]);
  const [selected, setSelected] = useState(connection.calendarId ?? "primary");
  const [pending, startTransition] = useTransition();

  function handleLoadCalendars(): void {
    setGeneralError(null);
    startTransition(async () => {
      const res = await listGoogleCalendarsForUserAction();
      if (!res.ok) {
        setGeneralError(res.error);
        return;
      }
      setCalendars(res.data);
      if (res.data.length > 0 && !res.data.some((c) => c.id === selected)) {
        const primary = res.data.find((c) => c.primary) ?? res.data[0]!;
        setSelected(primary.id);
      }
    });
  }

  function handleSaveCalendar(): void {
    setGeneralError(null);
    const row = calendars.find((c) => c.id === selected);
    startTransition(async () => {
      const res = await setGoogleCalendarIdAction(
        selected,
        row?.summary ?? null,
      );
      if (!res.ok) {
        setGeneralError(res.error);
        return;
      }
      router.refresh();
    });
  }

  function handleDisconnect(): void {
    if (
      !window.confirm(
        "Desconectar Google Calendar? Reuniões que você criar não sincronizarão até reconectar.",
      )
    ) {
      return;
    }
    setGeneralError(null);
    startTransition(async () => {
      const res = await disconnectGoogleCalendarAction();
      if (!res.ok) {
        setGeneralError(res.error);
        return;
      }
      router.refresh();
    });
  }

  const connectHref =
    "/api/integrations/google-calendar/connect?returnTo=" +
    encodeURIComponent("/profile");

  return (
    <Card className="max-w-lg mt-8">
      <h2 className="text-sm font-semibold text-ink mb-1">Google Calendar</h2>
      <p className="text-xs text-mute mb-4">
        Conecte sua conta para sincronizar reuniões que você criar e ver sua
        agenda na Home.
      </p>

      {!configured ? (
        <p className="text-xs text-warning">
          OAuth Google não configurado neste ambiente (GOOGLE_CLIENT_ID /
          GOOGLE_CLIENT_SECRET).
        </p>
      ) : connection.connected ? (
        <div className="space-y-4">
          {connection.reconnectRequiredAt ? (
            <p className="text-xs text-warning border border-warning/40 rounded px-2 py-1.5">
              Reconecte o Google Calendar — há um evento órfão ou token revogado
              pendente de limpeza manual no Google.
            </p>
          ) : null}
          <p className="text-xs text-mute">
            Conta:{" "}
            <span className="font-mono text-ink">
              {connection.accountEmail ?? "—"}
            </span>
          </p>
          <p className="text-xs text-mute">
            Calendário:{" "}
            <span className="text-ink">
              {connection.calendarSummary ?? connection.calendarId ?? "primary"}
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={handleLoadCalendars}
            >
              {calendars.length > 0 ? "Atualizar lista" : "Escolher calendário"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={handleDisconnect}
            >
              Desconectar
            </Button>
          </div>
          {calendars.length > 0 ? (
            <div className="space-y-2">
              <label className="text-xs text-mute" htmlFor="gcal-picker">
                Calendário de destino
              </label>
              <select
                id="gcal-picker"
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                disabled={pending}
              >
                {calendars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.summary}
                    {c.primary ? " (principal)" : ""}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                disabled={pending}
                onClick={handleSaveCalendar}
              >
                Salvar calendário
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <Link
          href={connectHref}
          className="inline-flex items-center justify-center rounded-md bg-oak px-3 py-1.5 text-sm font-medium text-cream hover:opacity-90"
        >
          Conectar Google Calendar
        </Link>
      )}

      {generalError ? (
        <p className="text-xs text-critical mt-3">{generalError}</p>
      ) : null}
    </Card>
  );
}