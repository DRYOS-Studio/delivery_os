import { describe, expect, it } from "vitest";
import {
  isOperationActiveForFinanceProjection,
  operationIdsActiveForFinanceFromRows,
} from "@/lib/db/queries/active-operation-ids-for-finance";

const ACTIVE = "11111111-1111-4111-8111-111111111111";
const ARCHIVED = "22222222-2222-4222-8222-222222222222";

describe("operationIdsActiveForFinanceFromRows", () => {
  it("inclui só operação em operação com cliente ativo", () => {
    const ids = operationIdsActiveForFinanceFromRows([
      {
        id: ACTIVE,
        archived_at: null,
        status: "em_operacao",
        client: { archived_at: null },
      },
      {
        id: ARCHIVED,
        archived_at: "2026-01-01T00:00:00Z",
        status: "em_operacao",
        client: { archived_at: null },
      },
    ]);
    expect(ids.has(ACTIVE)).toBe(true);
    expect(ids.has(ARCHIVED)).toBe(false);
  });
});

describe("isOperationActiveForFinanceProjection", () => {
  it("null operation_id não bloqueia", () => {
    const active = new Set([ACTIVE]);
    expect(isOperationActiveForFinanceProjection(null, active)).toBe(true);
    expect(isOperationActiveForFinanceProjection(ARCHIVED, active)).toBe(false);
  });
});