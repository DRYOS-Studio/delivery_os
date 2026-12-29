/** Path sem query — compara destinos de navegação mesmo com `?tab=` diferentes. */
export function sectionPathname(href: string): string {
  const raw = href.split("?")[0] ?? href;
  if (raw === "" || raw === "/") return "/";
  return raw.endsWith("/") ? raw.slice(0, -1) : raw;
}

export function isSameSection(a: string, b: string): boolean {
  return sectionPathname(a) === sectionPathname(b);
}