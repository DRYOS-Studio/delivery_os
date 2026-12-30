const DEFAULT_MARGIN = 8;
const DEFAULT_GAP = 4;

export type FloatingPlacement = {
  top: number;
  left: number;
  maxHeight?: number;
};

export type FloatingRects = {
  anchor: Pick<DOMRect, "top" | "left" | "right" | "bottom" | "width">;
  floating: { width: number; height: number };
  viewport: { width: number; height: number };
};

function anchorInViewport(
  anchor: FloatingRects["anchor"],
  viewport: FloatingRects["viewport"],
): boolean {
  return (
    anchor.bottom > 0 &&
    anchor.top < viewport.height &&
    anchor.right > 0 &&
    anchor.left < viewport.width
  );
}

export function isAnchorVisibleInViewport(
  anchor: FloatingRects["anchor"],
  viewport: FloatingRects["viewport"],
): boolean {
  return anchorInViewport(anchor, viewport);
}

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

  const spaceBelow = viewport.height - margin - (anchor.bottom + gap);
  const spaceAbove = anchor.top - gap - margin;
  const fitsBelow =
    anchor.bottom + gap + floating.height <= viewport.height - margin;
  const fitsAbove = anchor.top - gap - floating.height >= margin;

  let top = anchor.bottom + gap;
  let maxHeight: number | undefined;

  if (!fitsBelow && fitsAbove) {
    top = anchor.top - gap - floating.height;
  } else if (!fitsBelow && !fitsAbove) {
    if (spaceBelow >= spaceAbove && spaceBelow > 0) {
      top = anchor.bottom + gap;
      maxHeight = spaceBelow;
    } else if (spaceAbove > 0) {
      maxHeight = spaceAbove;
      top = Math.max(margin, anchor.top - gap - maxHeight);
    } else {
      top = Math.min(Math.max(margin, top), maxTop);
    }
  }

  let left = anchor.left;
  const overflowsRight = left + floating.width > viewport.width - margin;
  const alignEndLeft = anchor.right - floating.width;
  if (overflowsRight && alignEndLeft >= margin) {
    left = alignEndLeft;
  }

  left = Math.min(Math.max(margin, left), Math.max(margin, maxLeft));

  if (maxHeight === undefined) {
    top = Math.min(Math.max(margin, top), Math.max(margin, maxTop));
  }

  return maxHeight !== undefined
    ? { top, left, maxHeight }
    : { top, left };
}