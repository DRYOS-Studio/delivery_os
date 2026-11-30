import { describe, expect, it } from "vitest";
import { unpaidChargeIdsForRepoint } from "@/lib/db/client-contract-operation";

describe("unpaidChargeIdsForRepoint", () => {
  const id = (n: number) =>
    `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

  it("inclui prevista/emitida/atrasada sem pagamento", () => {
    const ids = unpaidChargeIdsForRepoint([
      { id: id(1), paid_amount: null, status: "prevista" },
      { id: id(2), paid_amount: 0, status: "emitida" },
      { id: id(3), paid_amount: null, status: "atrasada" },
    ]);
    expect(ids).toEqual([id(1), id(2), id(3)]);
  });

  it("exclui pagas, canceladas e com paid_amount > 0", () => {
    const ids = unpaidChargeIdsForRepoint([
      { id: id(1), paid_amount: 100, status: "paga" },
      { id: id(2), paid_amount: 50, status: "emitida" },
      { id: id(3), paid_amount: null, status: "paga" },
      { id: id(4), paid_amount: null, status: "cancelada" },
    ]);
    expect(ids).toEqual([]);
  });
});