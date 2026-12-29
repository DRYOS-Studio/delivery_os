"use client";

import { useRouter } from "next/navigation";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

type Props = {
  href: string;
  ariaLabel: string;
  children: ReactNode;
  className?: string;
};

/** Linha de tabela clicável (mouse, teclado e nova aba), sem link visível. */
export function ClickableTableBodyRow({
  href,
  ariaLabel,
  children,
  className,
}: Props) {
  const router = useRouter();

  function navigate(e: MouseEvent<HTMLTableRowElement>) {
    const target = e.target as HTMLElement;
    if (target.closest("a, button, input, select, textarea, [role='button']")) {
      return;
    }
    if (e.button === 1 || e.metaKey || e.ctrlKey || e.shiftKey) {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    if (e.button === 0) router.push(href);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTableRowElement>) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (e.metaKey || e.ctrlKey) {
        window.open(href, "_blank", "noopener,noreferrer");
      } else {
        router.push(href);
      }
    }
  }

  return (
    <tr
      role="link"
      tabIndex={0}
      aria-label={ariaLabel}
      onClick={navigate}
      onKeyDown={onKeyDown}
      className={cn(
        "border-b border-line last:border-b-0 hover:bg-surface transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-oak focus-visible:ring-inset",
        className,
      )}
    >
      {children}
    </tr>
  );
}