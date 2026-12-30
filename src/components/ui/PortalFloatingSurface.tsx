"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { measureFloatingNaturalSize } from "@/lib/a11y/measure-floating-natural-size";
import {
  computeFloatingMenuPosition,
  isAnchorVisibleInViewport,
} from "@/lib/utils/floating-menu-position";
import type { MenuDismissReason } from "@/lib/tasks/status-line-menu-keyboard";
import { cn } from "@/lib/utils/cn";

type Props = {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  onDismiss: (reason: MenuDismissReason) => void;
  children: React.ReactNode;
  className?: string;
} & Omit<React.ComponentPropsWithoutRef<"div">, "children">;

/**
 * Superfície flutuante em portal (position: fixed) ancorada a um trigger,
 * com reposicionamento em scroll/resize e fechamento por clique fora / Esc.
 */
export function PortalFloatingSurface({
  open,
  anchorRef,
  onDismiss,
  children,
  className,
  ...rest
}: Props): React.JSX.Element | null {
  const [placement, setPlacement] = useState<{
    top: number;
    left: number;
    maxHeight?: number;
  } | null>(null);
  const [mounted, setMounted] = useState(false);
  const surfaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    const surface = surfaceRef.current;
    if (!anchor || !surface) return;
    const anchorRect = anchor.getBoundingClientRect();
    if (
      !isAnchorVisibleInViewport(anchorRect, {
        width: window.innerWidth,
        height: window.innerHeight,
      })
    ) {
      onDismiss("anchor-hidden");
      return;
    }
    const { width, height } = measureFloatingNaturalSize(surface);
    setPlacement(
      computeFloatingMenuPosition({
        anchor: anchorRect,
        floating: { width, height },
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight,
        },
      }),
    );
  }, [anchorRef, onDismiss]);

  useLayoutEffect(() => {
    if (!open) {
      setPlacement(null);
      return;
    }
    updatePosition();
  }, [open, updatePosition, children]);

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = () => updatePosition();
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    function onPointer(e: MouseEvent) {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target)) return;
      if (surfaceRef.current?.contains(target)) return;
      onDismiss("outside");
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onDismiss("escape");
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, anchorRef, onDismiss]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      ref={surfaceRef}
      {...rest}
      className={cn(
        "fixed z-50 border border-line bg-card shadow-md overflow-y-auto",
        placement ? "visible" : "invisible",
        className,
      )}
      style={
        placement
          ? {
              top: placement.top,
              left: placement.left,
              ...(placement.maxHeight !== undefined
                ? { maxHeight: placement.maxHeight }
                : {}),
            }
          : { top: 0, left: 0 }
      }
    >
      {children}
    </div>,
    document.body,
  );
}