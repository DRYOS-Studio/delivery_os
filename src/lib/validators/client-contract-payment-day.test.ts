import { describe, expect, it } from "vitest";
import { clientContractFormSchema } from "@/lib/validators/client-contract";
import {
  createClientContractMcpSchema,
  updateClientContractMcpSchema,
} from "@/lib/mcp/tool-args/contracts";

const formBase = {
  label: "Contrato teste",
  status: "vigente" as const,
};

const mcpCreateBase = {
  client_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  label: "Contrato teste",
  status: "vigente" as const,
};

describe("payment_day_of_month form schema (1–30)", () => {
  it("aceita 29 e 30", () => {
    expect(
      clientContractFormSchema.safeParse({
        ...formBase,
        payment_day_of_month: "29",
      }).success,
    ).toBe(true);
    expect(
      clientContractFormSchema.safeParse({
        ...formBase,
        payment_day_of_month: "30",
      }).success,
    ).toBe(true);
  });

  it("rejeita 31", () => {
    const r = clientContractFormSchema.safeParse({
      ...formBase,
      payment_day_of_month: "31",
    });
    expect(r.success).toBe(false);
  });
});

describe("payment_day_of_month MCP schemas (1–30)", () => {
  it("create aceita 29 e 30", () => {
    expect(
      createClientContractMcpSchema.safeParse({
        ...mcpCreateBase,
        payment_day_of_month: 29,
      }).success,
    ).toBe(true);
    expect(
      createClientContractMcpSchema.safeParse({
        ...mcpCreateBase,
        payment_day_of_month: 30,
      }).success,
    ).toBe(true);
  });

  it("create rejeita 31", () => {
    expect(
      createClientContractMcpSchema.safeParse({
        ...mcpCreateBase,
        payment_day_of_month: 31,
      }).success,
    ).toBe(false);
  });

  it("update aceita 30", () => {
    expect(
      updateClientContractMcpSchema.safeParse({
        contract_id: "8e79c305-1629-4f82-8dbe-6ce9cbde1369",
        payment_day_of_month: 30,
      }).success,
    ).toBe(true);
  });
});