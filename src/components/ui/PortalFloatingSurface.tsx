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
import { computeFloatingMenuPosition } from "@/lib/utils/floating-menu-position";
import { cn } from "@/lib/utils/cn";

type Props = {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  onDismiss: () => void;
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
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(
    null,
  );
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
    const floatingRect = surface.getBoundingClientRect();
    setCoords(
      computeFloatingMenuPosition({
        anchor: anchorRect,
        floating: {
          width: floatingRect.width,
          height: floatingRect.height,
        },
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight,
        },
      }),
    );
  }, [anchorRef]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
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
      onDismiss();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onDismiss();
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
        "fixed z-50 border border-line bg-card shadow-md",
        coords ? "visible" : "invisible",
        className,
      )}
      style={
        coords
          ? { top: coords.top, left: coords.left }
          : { top: 0, left: 0 }
      }
    >
      {children}
    </div>,
    document.body,
  );
}