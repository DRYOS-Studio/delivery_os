import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  persistFinancialHiddenPreference,
  writeFinancialHiddenToStorage,
} from "@/lib/financial-privacy/read-storage";
import {
  FINANCIAL_VALUES_HIDDEN_COOKIE,
  FINANCIAL_VALUES_HIDDEN_STORAGE_KEY,
} from "@/lib/financial-privacy/constants";
import { readFinancialHiddenFromCookie } from "@/lib/financial-privacy/cookie-client";

describe("financial privacy cookie (fonte de verdade)", () => {
  let cookieJar: string;

  beforeEach(() => {
    cookieJar = "";
    vi.stubGlobal("document", {
      get cookie() {
        return cookieJar;
      },
      set cookie(v: string) {
        if (v.includes(`${FINANCIAL_VALUES_HIDDEN_COOKIE}=;`)) {
          cookieJar = cookieJar.replace(
            new RegExp(`${FINANCIAL_VALUES_HIDDEN_COOKIE}=[^;]*;?`),
            "",
          );
          return;
        }
        const pair = v.split(";")[0];
        if (!pair) return;
        if (cookieJar && !cookieJar.endsWith("; ")) cookieJar += "; ";
        cookieJar += pair;
      },
      documentElement: {},
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persiste oculto no cookie", () => {
    persistFinancialHiddenPreference(true);
    expect(readFinancialHiddenFromCookie()).toBe(true);
  });

  it("quando localStorage falha ao ocultar, cookie permanece", () => {
    vi.stubGlobal("window", {
      localStorage: {
        setItem: () => {
          throw new Error("quota");
        },
        removeItem: () => undefined,
        getItem: () => null,
      },
    });
    persistFinancialHiddenPreference(true);
    expect(readFinancialHiddenFromCookie()).toBe(true);
    const ok = writeFinancialHiddenToStorage(true);
    expect(ok).toBe(false);
  });
});

describe("financial privacy storage espelho", () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storage.set(k, v);
        },
        removeItem: (k: string) => {
          storage.delete(k);
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("espelha chave 1 quando oculto", () => {
    writeFinancialHiddenToStorage(true);
    expect(storage.get(FINANCIAL_VALUES_HIDDEN_STORAGE_KEY)).toBe("1");
    writeFinancialHiddenToStorage(false);
    expect(storage.has(FINANCIAL_VALUES_HIDDEN_STORAGE_KEY)).toBe(false);
  });
});