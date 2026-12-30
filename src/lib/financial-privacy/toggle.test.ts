import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  readFinancialHiddenFromStorage,
  writeFinancialHiddenToStorage,
} from "@/lib/financial-privacy/read-storage";
import { FINANCIAL_VALUES_HIDDEN_STORAGE_KEY } from "@/lib/financial-privacy/constants";

describe("financial privacy storage", () => {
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
    vi.stubGlobal("document", {
      cookie: "",
      documentElement: { dataset: {} as DOMStringMap },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persiste preferência oculta no localStorage", () => {
    writeFinancialHiddenToStorage(true);
    expect(storage.get(FINANCIAL_VALUES_HIDDEN_STORAGE_KEY)).toBe("1");
    expect(readFinancialHiddenFromStorage()).toBe(true);
  });

  it("remove chave quando visível", () => {
    writeFinancialHiddenToStorage(true);
    writeFinancialHiddenToStorage(false);
    expect(storage.has(FINANCIAL_VALUES_HIDDEN_STORAGE_KEY)).toBe(false);
    expect(readFinancialHiddenFromStorage()).toBe(false);
  });
});