import type { AccountPayableRow } from "@/lib/db/queries/accounts-payable";
import type { FinancialSettingsRow } from "@/lib/db/queries/financial-settings";
import {
  taxDasCompetencesWithRealGuide,
} from "@/lib/utils/real-cash-flow";
import { addCalendarDays } from "@/lib/utils/calendar-date";

export type FinanceOverviewAlert =
  | {
      kind: "initial_cash_missing";
      message: string;
      href: string;
    }
  | {
      kind: "das_estimate_only";
      message: string;
      href: string;
      competenceYm: string;
    }
  | {
      kind: "payables_due_soon";
      message: string;
      href: string;
    };

export function previousCompetenceYm(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  let year = y ?? 2000;
  let month = (m ?? 1) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, "0")}`;
}

function payableDueAlert(
  payables: Pick<AccountPayableRow, "status" | "dueDate" | "paidAt">[],
  asOf: string,
): boolean {
  const horizon = addCalendarDays(asOf, 7);
  return payables.some((p) => {
    if (p.status === "cancelada" || p.status === "paga" || p.paidAt) {
      return false;
    }
    if (p.dueDate < asOf) return true;
    return p.dueDate <= horizon;
  });
}

export function buildFinanceOverviewAlerts(input: {
  settings: FinancialSettingsRow;
  competenceYm: string;
  asOf: string;
  accountsPayable: AccountPayableRow[];
}): FinanceOverviewAlert[] {
  const alerts: FinanceOverviewAlert[] = [];

  if (
    input.settings.initialCashBalance === null ||
    input.settings.initialCashDate === null
  ) {
    alerts.push({
      kind: "initial_cash_missing",
      message:
        "Saldo inicial do caixa não configurado. Defina a base em Configurações para acompanhar o caixa real.",
      href: "/admin/financeiro?secao=configuracoes",
    });
  }

  const prevYm = previousCompetenceYm(input.competenceYm);
  const dasWithGuide = taxDasCompetencesWithRealGuide(input.accountsPayable);
  if (!dasWithGuide.has(prevYm)) {
    alerts.push({
      kind: "das_estimate_only",
      message: `DAS da competência ${prevYm} ainda sem guia real em Contas a pagar — o caixa usa estimativa até você lançar a guia.`,
      href: `/admin/financeiro?secao=pagar&visao=contas&competencia=${prevYm}`,
      competenceYm: prevYm,
    });
  }

  if (payableDueAlert(input.accountsPayable, input.asOf)) {
    alerts.push({
      kind: "payables_due_soon",
      message:
        "Há contas a pagar vencidas ou vencendo em até 7 dias, ou passivos em aberto. Revise em Pagar.",
      href: "/admin/financeiro?secao=pagar&visao=contas",
    });
  }

  return alerts;
}