"use client";

import {
  Briefcase,
  Check,
  CornerDownLeft,
  Eye,
  EyeOff,
  ListChecks,
  Search,
  Users,
} from "lucide-react";
import { useFinancialPrivacy } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { useRouter, usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  commandSearchAction,
  type CommandSearchResult,
} from "@/lib/actions/command-search";
import {
  COMMAND_RECENTS_STORAGE_KEY,
  primaryNavShortcuts,
  revalidateCommandRecents,
  type CommandRecentEntry,
  type NavCommandItem,
} from "@/lib/command/nav-commands";
import { useAppNavigation } from "@/components/layout/AppNavigationProvider";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { sectionTitleForHref } from "@/lib/navigation/section-titles";
import { cn } from "@/lib/utils/cn";

type PaletteRow =
  | { kind: "nav"; item: NavCommandItem }
  | { kind: "client"; id: string; label: string; href: string; meta?: string }
  | { kind: "operation"; id: string; label: string; href: string; meta?: string }
  | { kind: "task"; id: string; label: string; href: string; meta?: string }
  | { kind: "financial_privacy" };

type CommandPaletteContextValue = {
  openPalette: () => void;
  isMac: boolean;
};

const CommandPaletteContext = createContext<CommandPaletteContextValue | null>(
  null,
);

export function useCommandPalette(): CommandPaletteContextValue {
  const ctx = useContext(CommandPaletteContext);
  if (!ctx) {
    return {
      openPalette: () => {},
      isMac: false,
    };
  }
  return ctx;
}

function readRecents(): CommandRecentEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(COMMAND_RECENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is CommandRecentEntry =>
        typeof x === "object" &&
        x !== null &&
        "id" in x &&
        "type" in x &&
        "label" in x &&
        "href" in x,
    );
  } catch {
    return [];
  }
}

function writeRecents(entries: CommandRecentEntry[]) {
  try {
    window.localStorage.setItem(
      COMMAND_RECENTS_STORAGE_KEY,
      JSON.stringify(entries.slice(0, 5)),
    );
  } catch {
    /* quota / privado */
  }
}

function pushRecent(entry: CommandRecentEntry) {
  const prev = readRecents();
  const next = [
    entry,
    ...prev.filter((r) => !(r.type === entry.type && r.id === entry.id)),
  ].slice(0, 5);
  writeRecents(next);
}

function rowsFromResult(result: CommandSearchResult | null): PaletteRow[] {
  if (!result) return [];
  const rows: PaletteRow[] = [];
  for (const item of result.nav.slice(0, 5)) rows.push({ kind: "nav", item });
  for (const c of result.clients.slice(0, 5)) {
    rows.push({
      kind: "client",
      id: c.id,
      label: c.label,
      href: c.href,
      ...(c.meta ? { meta: c.meta } : {}),
    });
  }
  for (const o of result.operations.slice(0, 5)) {
    rows.push({
      kind: "operation",
      id: o.id,
      label: o.label,
      href: o.href,
      ...(o.meta ? { meta: o.meta } : {}),
    });
  }
  for (const t of result.tasks.slice(0, 5)) {
    rows.push({
      kind: "task",
      id: t.id,
      label: t.label,
      href: t.href,
      ...(t.meta ? { meta: t.meta } : {}),
    });
  }
  return rows;
}

function rowsFromInitial(
  recents: CommandRecentEntry[],
  shortcuts: NavCommandItem[],
): PaletteRow[] {
  const rows: PaletteRow[] = [];
  const seen = new Set<string>();
  for (const r of recents) {
    const key = `${r.type}:${r.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (r.type === "nav") {
      rows.push({
        kind: "nav",
        item: {
          id: r.id,
          label: r.label,
          href: r.href,
        },
      });
    } else if (r.type === "client") {
      rows.push({ kind: "client", id: r.id, label: r.label, href: r.href });
    } else if (r.type === "operation") {
      rows.push({ kind: "operation", id: r.id, label: r.label, href: r.href });
    } else {
      rows.push({ kind: "task", id: r.id, label: r.label, href: r.href });
    }
    if (rows.length >= 5) return rows;
  }
  for (const item of shortcuts) {
    const key = `nav:${item.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ kind: "nav", item });
    if (rows.length >= 5) break;
  }
  return rows;
}

function rowIcon(kind: PaletteRow["kind"]) {
  switch (kind) {
    case "nav":
      return Search;
    case "client":
      return Users;
    case "operation":
      return Briefcase;
    case "task":
      return ListChecks;
    case "financial_privacy":
      return Eye;
    default: {
      const _x: never = kind;
      return _x;
    }
  }
}

function groupLabelForIndex(rows: PaletteRow[], index: number): string | null {
  const row = rows[index];
  if (!row) return null;
  const prev = index > 0 ? rows[index - 1] : null;
  const label = (() => {
    switch (row.kind) {
      case "nav":
        return "Ir para";
      case "client":
        return "Clientes";
      case "operation":
        return "Operações";
      case "task":
        return "Tarefas abertas";
      case "financial_privacy":
        return "Ações";
      default: {
        const _x: never = row;
        return _x;
      }
    }
  })();
  if (!prev || prev.kind !== row.kind) return label;
  return null;
}

export function CommandPaletteProvider({
  isAdmin,
  enabled,
  children,
}: {
  isAdmin: boolean;
  enabled: boolean;
  children: ReactNode;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const isMac = useMemo(() => {
    if (typeof navigator === "undefined") return false;
    return /Mac|iPhone|iPad|iPod/i.test(navigator.platform);
  }, []);

  const openPalette = useCallback(() => {
    if (!enabled) return;
    setOpen(true);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const mod = isMac ? e.metaKey : e.ctrlKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, isMac]);

  return (
    <CommandPaletteContext.Provider value={{ openPalette, isMac }}>
      {children}
      {enabled && open ? (
        <CommandPaletteDialog
          isAdmin={isAdmin}
          isMac={isMac}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </CommandPaletteContext.Provider>
  );
}

function CommandPaletteDialog({
  isAdmin,
  isMac,
  onClose,
}: {
  isAdmin: boolean;
  isMac: boolean;
  onClose: () => void;
}): React.JSX.Element {
  const router = useRouter();
  const pathname = usePathname();
  const { runProgrammaticSectionNavigation } = useAppNavigation();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 180);
  const [activeIndex, setActiveIndex] = useState(0);
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<CommandSearchResult | null>(null);
  const [staleResult, setStaleResult] = useState<CommandSearchResult | null>(
    null,
  );
  const requestSeq = useRef(0);

  const role = isAdmin ? "admin" : "member";
  const { hidden: financialHidden, toggle: toggleFinancialPrivacy } =
    useFinancialPrivacy();

  const shortcuts = useMemo(
    () => primaryNavShortcuts(role),
    [role],
  );

  const recents = useMemo(() => {
    return revalidateCommandRecents(readRecents(), role);
  }, [role]);

  const showingSearch = debounced.trim().length >= 2;

  const displayRows = useMemo(() => {
    if (showingSearch) {
      const base = result ?? staleResult;
      return rowsFromResult(base);
    }
    const base = rowsFromInitial(recents, shortcuts);
    if (!isAdmin) return base;
    return [...base, { kind: "financial_privacy" as const }];
  }, [showingSearch, result, staleResult, recents, shortcuts, isAdmin]);

  const dimmed = showingSearch && searching;

  useEffect(() => {
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, []);

  const pathnameSeen = useRef(false);
  useEffect(() => {
    if (!pathnameSeen.current) {
      pathnameSeen.current = true;
      return;
    }
    onClose();
  }, [pathname, onClose]);

  const handleClose = useCallback(() => {
    onClose();
    const el = restoreFocusRef.current;
    if (el?.focus) {
      window.setTimeout(() => el.focus(), 0);
    }
  }, [onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [debounced, showingSearch]);

  useEffect(() => {
    if (!showingSearch) {
      setResult(null);
      setStaleResult(null);
      setSearching(false);
      return;
    }
    const seq = ++requestSeq.current;
    setSearching(true);
    void (async () => {
      const res = await commandSearchAction(debounced);
      if (seq !== requestSeq.current) return;
      setSearching(false);
      if (!res.ok) return;
      setResult(res.data);
      setStaleResult(res.data);
    })();
  }, [debounced, showingSearch]);

  const activateRow = useCallback(
    (row: PaletteRow) => {
      if (row.kind === "financial_privacy") {
        toggleFinancialPrivacy();
        handleClose();
        return;
      }
      let entry: CommandRecentEntry;
      if (row.kind === "nav") {
        entry = {
          id: row.item.id,
          type: "nav",
          label: row.item.label,
          href: row.item.href,
        };
      } else {
        entry = {
          id: row.id,
          type: row.kind,
          label: row.label,
          href: row.href,
        };
      }
      pushRecent(entry);
      handleClose();
      const href = row.kind === "nav" ? row.item.href : row.href;
      const titleOverride =
        row.kind === "nav"
          ? row.item.label
          : row.label.trim() || sectionTitleForHref(href, { isAdmin });
      runProgrammaticSectionNavigation(href, titleOverride, () => {
        router.push(href);
      });
    },
    [
      handleClose,
      isAdmin,
      runProgrammaticSectionNavigation,
      router,
      toggleFinancialPrivacy,
    ],
  );

  useEffect(() => {
    const max = Math.max(displayRows.length - 1, 0);
    if (activeIndex > max) setActiveIndex(max);
  }, [activeIndex, displayRows.length]);

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, displayRows.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const row = displayRows[activeIndex];
      if (row) activateRow(row);
    }
  };

  const emptySearch =
    showingSearch &&
    !searching &&
    displayRows.length === 0 &&
    (result !== null || staleResult !== null);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Fechar busca"
        onClick={handleClose}
      />
      <div
        className="relative bg-card border border-line rounded-lg shadow-lg w-full max-w-xl overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Busca rápida"
      >
        <div className="flex items-center gap-2 px-3 py-2 border-b border-line focus-within:border-line-strong">
          <Search className="w-4 h-4 text-mute shrink-0" strokeWidth={1.75} />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Buscar clientes, operações, tarefas…"
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-mute outline-none border-none focus:ring-0"
            aria-controls={listId}
            aria-activedescendant={
              displayRows[activeIndex]
                ? `${listId}-option-${activeIndex}`
                : undefined
            }
            autoComplete="off"
            spellCheck={false}
          />
          <span className="font-mono text-[10px] text-mute hidden sm:inline">
            {isMac ? "⌘K" : "Ctrl+K"}
          </span>
        </div>

        <div className={cn(dimmed && "opacity-60")}>
          <ul
            id={listId}
            role="listbox"
            className="max-h-[min(60vh,420px)] overflow-y-auto py-1"
          >
            {displayRows.map((row, index) => {
              const group = groupLabelForIndex(displayRows, index);
              const active = index === activeIndex;
              const Icon =
                row.kind === "financial_privacy"
                  ? financialHidden
                    ? EyeOff
                    : Eye
                  : rowIcon(row.kind);
              const label =
                row.kind === "financial_privacy"
                  ? financialHidden
                    ? "Mostrar valores financeiros"
                    : "Esconder valores financeiros"
                  : row.kind === "nav"
                    ? row.item.label
                    : row.label;
              const meta =
                row.kind === "nav" || row.kind === "financial_privacy"
                  ? undefined
                  : row.meta ?? undefined;
              return (
                <li
                  key={`${row.kind}-${
                    row.kind === "nav"
                      ? row.item.id
                      : row.kind === "financial_privacy"
                        ? "toggle"
                        : row.id
                  }-${index}`}
                >
                  {group ? (
                    <p className="px-3 pt-2 pb-1 font-mono text-[10px] uppercase tracking-wide text-mute-soft">
                      {group}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    id={`${listId}-option-${index}`}
                    role="option"
                    aria-selected={active}
                    className={cn(
                      "w-full flex items-center gap-2 px-3 py-2 text-left text-sm transition-colors",
                      active ? "bg-surface text-ink" : "text-mute hover:bg-surface hover:text-ink",
                    )}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => activateRow(row)}
                  >
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    <span className="flex-1 truncate">{label}</span>
                    {meta ? (
                      <span className="font-mono text-[10px] text-mute truncate max-w-[40%]">
                        {meta}
                      </span>
                    ) : null}
                    {active ? (
                      <CornerDownLeft
                        className="w-3.5 h-3.5 text-mute-soft shrink-0"
                        strokeWidth={1.75}
                      />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {emptySearch ? (
          <div className="px-3 py-4 border-t border-line space-y-3">
            <p className="text-sm text-mute">
              Nenhum resultado para &quot;{debounced.trim()}&quot;
            </p>
            <p className="font-mono text-[10px] uppercase tracking-wide text-mute-soft">
              Atalhos principais
            </p>
            <ul className="flex flex-wrap gap-2">
              {shortcuts.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-sm text-xs text-mute hover:text-ink hover:bg-surface border border-line"
                    onClick={() =>
                      activateRow({ kind: "nav", item: s })
                    }
                  >
                    <Check className="w-3 h-3" strokeWidth={1.75} />
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
