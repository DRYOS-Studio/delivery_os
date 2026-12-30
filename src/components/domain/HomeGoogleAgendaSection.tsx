import { CalendarDays, ExternalLink, Video } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import type { GoogleAgendaLoad } from "@/lib/google-calendar/load-agenda";
import { formatDateTimeBR } from "@/lib/utils/datetime";

export function HomeGoogleAgendaSection({
  agenda,
}: {
  agenda: GoogleAgendaLoad;
}): React.JSX.Element | null {
  if (agenda.kind === "hidden" || agenda.kind === "disconnected") {
    return null;
  }

  if (agenda.kind === "error") {
    return (
      <section className="mb-8">
        <h2 className="font-display text-lg font-semibold text-ink mb-3 flex items-center gap-2">
          <CalendarDays className="w-5 h-5 text-mute" strokeWidth={1.75} />
          Agenda Google
        </h2>
        <Card className="text-sm text-mute">
          Não foi possível carregar a agenda agora. Tente novamente em instantes.
        </Card>
      </section>
    );
  }

  const label = agenda.calendarLabel ?? "Calendário conectado";

  return (
    <section className="mb-8">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
          <CalendarDays className="w-5 h-5 text-mute" strokeWidth={1.75} />
          Agenda Google
        </h2>
        <Pill variant="neutral">{label}</Pill>
      </div>
      <p className="text-xs text-mute mb-3">
        Próximos compromissos no calendário organizacional
        {agenda.accountEmail ? ` (${agenda.accountEmail})` : ""}.
      </p>
      {agenda.items.length === 0 ? (
        <Card className="text-sm text-mute">Nenhum evento nos próximos dias.</Card>
      ) : (
        <ul className="space-y-2">
          {agenda.items.map((item) => (
            <li key={item.id}>
              <Card className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-3">
                <div>
                  <p className="font-medium text-sm text-ink">{item.title}</p>
                  <p className="font-mono text-[11px] text-mute mt-0.5">
                    {formatDateTimeBR(item.startIso)}
                    {item.endIso ? ` → ${formatDateTimeBR(item.endIso)}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 text-xs shrink-0">
                  {item.meetLink && (
                    <Link
                      href={item.meetLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-oak hover:underline"
                    >
                      <Video className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Meet
                    </Link>
                  )}
                  {item.htmlLink && (
                    <Link
                      href={item.htmlLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-oak hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Google
                    </Link>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}