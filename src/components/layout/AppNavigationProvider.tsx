"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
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

  const clearPendingNavigation = useCallback(() => {
    setPending(null);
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

  useEffect(() => {
    if (!pending) return;
    if (sectionPathname(pathname) === pending.targetPath) {
      setPending(null);
    }
  }, [pathname, pending]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(null);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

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
    }),
    [pending, beginSectionNavigation, clearPendingNavigation, isNavItemActive],
  );

  const showSkeleton = pending !== null;

  return (
    <AppNavigationContext.Provider value={value}>
      {showSkeleton ? (
        <SectionNavigationSkeleton title={pending.title} />
      ) : (
        children
      )}
    </AppNavigationContext.Provider>
  );
}