/** Altura/largura do conteúdo sem o teto de maxHeight aplicado. */
export function measureFloatingNaturalSize(surface: HTMLElement): {
  width: number;
  height: number;
} {
  const prevMaxHeight = surface.style.maxHeight;
  surface.style.maxHeight = "none";
  const height = surface.scrollHeight;
  const width = surface.offsetWidth;
  surface.style.maxHeight = prevMaxHeight;
  return { width, height };
}