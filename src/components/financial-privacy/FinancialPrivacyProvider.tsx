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
import {
  persistFinancialHiddenPreference,
  readFinancialHiddenFromStorage,
} from "@/lib/financial-privacy/read-storage";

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

  useEffect(() => {
    const fromStorage = readFinancialHiddenFromStorage();
    setHiddenState(fromStorage);
    persistFinancialHiddenPreference(fromStorage);
  }, []);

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