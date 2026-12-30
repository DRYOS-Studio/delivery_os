import { vi } from "vitest";

vi.mock("@/lib/financial-privacy/server", () => ({
  getServerFinancialValuesHidden: vi.fn(async () => false),
}));