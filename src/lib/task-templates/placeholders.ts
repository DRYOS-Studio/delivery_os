/** Substitui marcadores de cliente no título/descrição do modelo. */
export function applyTemplatePlaceholders(
  text: string,
  clientName: string,
): string {
  const name = clientName.trim();
  if (!name) return text;
  return text
    .replace(/\{\{\s*cliente\s*\}\}/gi, name)
    .replace(/\[cliente\]/gi, name);
}

export function addDaysIso(baseDate: string, offsetDays: number): string {
  const d = new Date(`${baseDate}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function isoWeekdayUtc(isoDate: string): number {
  return new Date(`${isoDate}T12:00:00.000Z`).getUTCDay();
}

/**
 * Soma dias corridos a partir de D0 e empurra sábado/domingo para a segunda seguinte.
 * Feriados não entram no cálculo.
 */
export function dueDateFromD0(baseDate: string, offsetDays: number): string {
  let iso = addDaysIso(baseDate, offsetDays);
  const weekday = isoWeekdayUtc(iso);
  if (weekday === 6) iso = addDaysIso(iso, 2);
  else if (weekday === 0) iso = addDaysIso(iso, 1);
  return iso;
}