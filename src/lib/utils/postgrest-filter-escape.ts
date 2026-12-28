/** Escapa curingas ILIKE (`%`, `_`) e metacaracteres do filtro `.or()` do PostgREST. */
export function escapePostgrestIlike(term: string): string {
  return term
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .replace(/,/g, "\\,")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}