import { describe, expect, it } from "vitest";
import {
  attachRunningBalances,
  chargeProjectionLabel,
  computeProjected30dWindow,
  findNegativeCashNadir,
  type CashFlowUpcomingEvent,
} from "@/lib/utils/real-cash-flow";

describe("chargeProjectionLabel", () => {
  it("prefixa nome do cliente quando disponível", () => {
    expect(chargeProjectionLabel("Acme", "Cobrança prevista")).toBe(
      "Acme — Cobrança prevista",
    );
  });

  it("mantém suffix sem cliente", () => {
    expect(chargeProjectionLabel(null, "Cobrança prevista")).toBe(
      "Cobrança prevista",
    );
    expect(chargeProjectionLabel("  ", "Liquidação de cobrança")).toBe(
      "Liquidação de cobrança",
    );
  });
});

describe("attachRunningBalances", () => {
  const events: CashFlowUpcomingEvent[] = [
    {
      date: "2026-03-05",
      amount: 500,
      direction: "in",
      label: "Entrada",
      kind: "charge",
    },
    {
      date: "2026-03-10",
      amount: 2000,
      direction: "out",
      label: "Saída",
      kind: "payable",
    },
    {
      date: "2026-03-15",
      amount: 3000,
      direction: "in",
      label: "Entrada 2",
      kind: "charge",
    },
  ];

  it("acumula saldo linha a linha", () => {
    const rows = attachRunningBalances(1000, events);
    expect(rows.map((r) => r.balanceAfter)).toEqual([1500, -500, 2500]);
  });
});

describe("findNegativeCashNadir", () => {
  it("detecta menor saldo negativo intermediário", () => {
    const rows = attachRunningBalances(1000, [
      {
        date: "2026-03-01",
        amount: 500,
        direction: "out",
        label: "A",
        kind: "payable",
      },
      {
        date: "2026-03-20",
        amount: 2000,
        direction: "in",
        label: "B",
        kind: "charge",
      },
    ]);
    expect(rows[0]?.balanceAfter).toBe(500);
    expect(rows[1]?.balanceAfter).toBe(2500);
    expect(findNegativeCashNadir(rows)).toBeNull();

    const dip = attachRunningBalances(200, [
      {
        date: "2026-03-05",
        amount: 800,
        direction: "out",
        label: "X",
        kind: "payable",
      },
      {
        date: "2026-03-06",
        amount: 100,
        direction: "out",
        label: "Y",
        kind: "payable",
      },
      {
        date: "2026-03-25",
        amount: 2000,
        direction: "in",
        label: "Z",
        kind: "charge",
      },
    ]);
    expect(findNegativeCashNadir(dip)).toEqual({
      date: "2026-03-06",
      balance: -700,
    });
  });
});

describe("computeProjected30dWindow — labels de cobrança", () => {
  it("inclui nome do cliente em cobrança prevista", () => {
    const r = computeProjected30dWindow(
      {
        initialCashBalance: 0,
        initialCashDate: null,
        charges: [
          {
            operation_id: "op-1",
            client_name: "Cliente Beta",
            status: "prevista",
            competence: "2026-03-01",
            due_date: "2026-03-15",
            amount: 2000,
            discount_amount: 0,
            paid_at: null,
            paid_amount: null,
            gateway_fee: null,
            net_received: null,
            settled_at: null,
          },
        ],
        disbursements: [],
        accountsPayable: [],
        operationFinancials: [],
        asOf: "2026-03-01",
      },
      1000,
    );
    expect(r.upcomingEvents[0]?.label).toBe(
      "Cliente Beta — Cobrança prevista",
    );
  });
});