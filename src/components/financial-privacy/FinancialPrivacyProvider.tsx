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
import { readFinancialHiddenFromCookie } from "@/lib/financial-privacy/cookie-client";
import {
  FINANCIAL_VALUES_HIDDEN_STORAGE_KEY,
} from "@/lib/financial-privacy/constants";
import { persistFinancialHiddenPreference } from "@/lib/financial-privacy/read-storage";

type FinancialPrivacyContextValue = {
  hidden: boolean;
  toggle: () => void;
  setHidden: (next: boolean) => void;
};

const FinancialPrivacyContext = createContext<FinancialPrivacyContextValue | null>(
  null,
);

type Props = {
  initialHidden: boolean;
  children: ReactNode;
};

export function FinancialPrivacyProvider({
  initialHidden,
  children,
}: Props): React.JSX.Element {
  const [hidden, setHiddenState] = useState(initialHidden);

  const syncFromCookie = useCallback(() => {
    setHiddenState(readFinancialHiddenFromCookie());
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === FINANCIAL_VALUES_HIDDEN_STORAGE_KEY || e.key === null) {
        syncFromCookie();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [syncFromCookie]);

  const setHidden = useCallback((next: boolean) => {
    setHiddenState(next);
    persistFinancialHiddenPreference(next);
  }, []);

  const toggle = useCallback(() => {
    setHiddenState((prev) => {
      const next = !prev;
      persistFinancialHiddenPreference(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ hidden, toggle, setHidden }),
    [hidden, toggle, setHidden],
  );

  return (
    <FinancialPrivacyContext.Provider value={value}>
      {children}
    </FinancialPrivacyContext.Provider>
  );
}

export function useFinancialPrivacy(): FinancialPrivacyContextValue {
  const ctx = useContext(FinancialPrivacyContext);
  if (!ctx) {
    return {
      hidden: false,
      toggle: () => {},
      setHidden: () => {},
    };
  }
  return ctx;
}

export function useFinancialValuesHidden(): boolean {
  return useFinancialPrivacy().hidden;
}