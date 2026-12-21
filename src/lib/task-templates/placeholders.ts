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