"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  isSameSection,
  sectionPathname,
} from "@/lib/navigation/section-path";
import { sectionTitleForHref } from "@/lib/navigation/section-titles";
import { SectionNavigationSkeleton } from "@/components/layout/SectionNavigationSkeleton";

type PendingNav = {
  targetPath: string;
  title: string;
};

type AppNavigationContextValue = {
  pending: PendingNav | null;
  beginSectionNavigation: (href: string, titleOverride?: string) => void;
  clearPendingNavigation: () => void;
  isNavItemActive: (href: string, pathnameActive: boolean) => boolean;
  /** Paleta e outros `router.push` — usa `startTransition` e limpa ao terminar. */
  runProgrammaticSectionNavigation: (
    href: string,
    titleOverride: string | undefined,
    navigate: () => void,
  ) => void;
  notifyLinkTransitionSettled: (href: string) => void;
};

const AppNavigationContext =
  createContext<AppNavigationContextValue | null>(null);

export function useAppNavigation(): AppNavigationContextValue {
  const ctx = useContext(AppNavigationContext);
  if (!ctx) {
    return {
      pending: null,
      beginSectionNavigation: () => {},
      clearPendingNavigation: () => {},
      isNavItemActive: (_href, pathnameActive) => pathnameActive,
      runProgrammaticSectionNavigation: (_href, _title, navigate) => {
        navigate();
      },
      notifyLinkTransitionSettled: () => {},
    };
  }
  return ctx;
}

export function AppNavigationProvider({
  children,
  isAdmin,
}: {
  children: ReactNode;
  isAdmin: boolean;
}) {
  const pathname = usePathname();
  const [pending, setPending] = useState<PendingNav | null>(null);
  const [isProgrammaticTransitioning, startProgrammaticTransition] =
    useTransition();
  const programmaticFlight = useRef(false);

  const clearPendingNavigation = useCallback(() => {
    setPending(null);
    programmaticFlight.current = false;
  }, []);

  const beginSectionNavigation = useCallback(
    (href: string, titleOverride?: string) => {
      const targetPath = sectionPathname(href);
      if (isSameSection(href, pathname)) {
        return;
      }
      const title =
        titleOverride?.trim() ||
        sectionTitleForHref(href, { isAdmin });
      setPending({ targetPath, title });
    },
    [isAdmin, pathname],
  );

  const runProgrammaticSectionNavigation = useCallback(
    (
      href: string,
      titleOverride: string | undefined,
      navigate: () => void,
    ) => {
      if (isSameSection(href, pathname)) {
        navigate();
        return;
      }
      beginSectionNavigation(href, titleOverride);
      programmaticFlight.current = true;
      startProgrammaticTransition(() => {
        navigate();
      });
    },
    [beginSectionNavigation, pathname],
  );

  const notifyLinkTransitionSettled = useCallback(
    (href: string) => {
      if (!pending) return;
      if (isSameSection(href, pending.targetPath)) {
        clearPendingNavigation();
      }
    },
    [clearPendingNavigation, pending],
  );

  useEffect(() => {
    if (!programmaticFlight.current) return;
    if (!isProgrammaticTransitioning) {
      clearPendingNavigation();
    }
  }, [clearPendingNavigation, isProgrammaticTransitioning]);

  useEffect(() => {
    const onPopState = () => {
      clearPendingNavigation();
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [clearPendingNavigation]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) clearPendingNavigation();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [clearPendingNavigation]);

  const isNavItemActive = useCallback(
    (href: string, pathnameActive: boolean) => {
      if (pending && isSameSection(href, pending.targetPath)) {
        return true;
      }
      return pathnameActive && !pending;
    },
    [pending],
  );

  const value = useMemo(
    () => ({
      pending,
      beginSectionNavigation,
      clearPendingNavigation,
      isNavItemActive,
      runProgrammaticSectionNavigation,
      notifyLinkTransitionSettled,
    }),
    [
      pending,
      beginSectionNavigation,
      clearPendingNavigation,
      isNavItemActive,
      runProgrammaticSectionNavigation,
      notifyLinkTransitionSettled,
    ],
  );

  const showSkeleton = pending !== null;

  return (
    <AppNavigationContext.Provider value={value}>
      {showSkeleton ? (
        <SectionNavigationSkeleton title={pending.title} />
      ) : null}
      <div
        className={showSkeleton ? "hidden" : undefined}
        aria-hidden={showSkeleton}
      >
        {children}
      </div>
    </AppNavigationContext.Provider>
  );
}