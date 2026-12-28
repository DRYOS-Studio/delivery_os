"use client";

import { ChevronDown } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Pill } from "@/components/ui/Pill";
import type { HubMoreMenuGroups } from "@/lib/utils/hub-more-menu";
import { cn } from "@/lib/utils/cn";

function MoreLinkPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-hidden
      className="absolute top-1.5 right-0.5 w-1.5 h-1.5 rounded-full bg-oak animate-pulse"
    />
  );
}

type Props = {
  groups: HubMoreMenuGroups;
  isActive: boolean;
};

export function HubMoreMenu({ groups, isActive }: Props): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const hasItems = groups.modules.length > 0 || groups.add.length > 0;

  const close = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || buttonRef.current?.contains(t)) {
        return;
      }
      close();
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open, close]);

  const focusItem = (index: number) => {
    const links = panelRef.current?.querySelectorAll<HTMLAnchorElement>(
      '[data-hub-more-item="true"]',
    );
    links?.[index]?.focus();
  };

  const onButtonKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpen((o) => !o);
    }
    if (e.key === "ArrowDown" && !open) {
      e.preventDefault();
      setOpen(true);
    }
  };

  const onPanelKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const links = panelRef.current?.querySelectorAll<HTMLAnchorElement>(
      '[data-hub-more-item="true"]',
    );
    if (!links?.length) return;
    e.preventDefault();
    const active = document.activeElement;
    let idx = Array.from(links).indexOf(active as HTMLAnchorElement);
    if (idx < 0) idx = 0;
    else if (e.key === "ArrowDown") idx = Math.min(idx + 1, links.length - 1);
    else idx = Math.max(idx - 1, 0);
    focusItem(idx);
  };

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => focusItem(0));
    }
  }, [open]);

  if (!hasItems) {
    return (
      <span
        className={cn(
          "relative shrink-0 px-3 py-2.5 text-sm font-medium border-b-2 border-transparent text-mute opacity-50 snap-start min-h-11 inline-flex items-center gap-1",
        )}
      >
        Mais
        <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden />
      </span>
    );
  }

  return (
    <div className="relative shrink-0 snap-start">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="menu"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onButtonKeyDown}
        className={cn(
          "relative inline-flex items-center gap-1 px-3 py-2.5 text-sm font-medium border-b-2 transition-colors min-h-11",
          isActive
            ? "border-oak text-ink"
            : "border-transparent text-mute hover:text-ink",
        )}
      >
        Mais
        <ChevronDown
          className={cn("w-3.5 h-3.5 transition-transform", open && "rotate-180")}
          strokeWidth={1.75}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          ref={panelRef}
          id={menuId}
          role="menu"
          onKeyDown={onPanelKeyDown}
          className="absolute right-0 top-full z-20 mt-0 w-[min(100vw-2rem,20rem)] md:w-72 border border-line bg-card rounded-b-lg shadow-lg py-2 max-md:left-0 max-md:right-0 max-md:w-full"
        >
          {groups.modules.length > 0 ? (
            <HubMoreSection title="Módulos">
              {groups.modules.map((item) => (
                <MoreRow
                  key={item.key}
                  item={item}
                  onNavigate={() => setOpen(false)}
                />
              ))}
            </HubMoreSection>
          ) : null}

          {groups.add.length > 0 ? (
            <HubMoreSection
              title="Adicionar"
              className={
                groups.modules.length > 0 ? "border-t border-line mt-2 pt-2" : ""
              }
            >
              {groups.add.map((item) => (
                <MoreRow
                  key={item.key}
                  item={item}
                  onNavigate={() => setOpen(false)}
                  variant="add"
                />
              ))}
            </HubMoreSection>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function HubMoreSection({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-mute">
        {title}
      </p>
      <ul>{children}</ul>
    </div>
  );
}

function MoreRow({
  item,
  onNavigate,
  variant = "module",
}: {
  item: {
    key: string;
    label: string;
    href: string;
    count?: number;
    meta?: string;
  };
  onNavigate: () => void;
  variant?: "module" | "add";
}) {
  const display =
    item.count !== undefined && item.count > 99 ? "99+" : item.count;

  return (
    <li>
      <Link
        href={item.href}
        prefetch={false}
        role="menuitem"
        data-hub-more-item="true"
        onClick={onNavigate}
        className={cn(
          "relative flex items-center justify-between gap-2 px-3 py-3 min-h-11 text-sm transition-colors hover:bg-surface",
          variant === "add" ? "text-oak" : "text-ink",
        )}
      >
        <span className="flex flex-col min-w-0">
          <span>{item.label}</span>
          {item.meta ? (
            <span className="text-xs text-mute truncate">{item.meta}</span>
          ) : null}
        </span>
        {display !== undefined ? (
          <Pill variant="neutral">{display}</Pill>
        ) : null}
        <MoreLinkPending />
      </Link>
    </li>
  );
}