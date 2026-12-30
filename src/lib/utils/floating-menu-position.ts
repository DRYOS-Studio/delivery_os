const DEFAULT_MARGIN = 8;
const DEFAULT_GAP = 4;

export type FloatingPlacement = {
  top: number;
  left: number;
};

export type FloatingRects = {
  anchor: Pick<DOMRect, "top" | "left" | "right" | "bottom" | "width">;
  floating: { width: number; height: number };
  viewport: { width: number; height: number };
};

/**
 * Posiciona um painel fixo relativo ao anchor com detecção básica de colisão
 * (acima/abaixo e clamp nas bordas da viewport). Coordenadas em pixels de viewport.
 */
export function computeFloatingMenuPosition(
  rects: FloatingRects,
  margin = DEFAULT_MARGIN,
  gap = DEFAULT_GAP,
): FloatingPlacement {
  const { anchor, floating, viewport } = rects;
  const maxLeft = viewport.width - margin - floating.width;
  const maxTop = viewport.height - margin - floating.height;

  let top = anchor.bottom + gap;
  const fitsBelow = top + floating.height <= viewport.height - margin;
  const fitsAbove = anchor.top - gap - floating.height >= margin;
  if (!fitsBelow && fitsAbove) {
    top = anchor.top - gap - floating.height;
  } else if (!fitsBelow && !fitsAbove) {
    top = Math.min(Math.max(margin, top), maxTop);
  }

  let left = anchor.left;
  const overflowsRight = left + floating.width > viewport.width - margin;
  const alignEndLeft = anchor.right - floating.width;
  if (overflowsRight && alignEndLeft >= margin) {
    left = alignEndLeft;
  }

  left = Math.min(Math.max(margin, left), Math.max(margin, maxLeft));

  top = Math.min(Math.max(margin, top), Math.max(margin, maxTop));

  return { top, left };
}