import { AdminFinancePayablesPanel } from "@/components/domain/AdminFinancePayablesPanel";
import { AdminFinanceReceivablesPanel } from "@/components/domain/AdminFinanceReceivablesPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireAdmin } from "@/lib/auth/server";
import { listAdminPayables } from "@/lib/db/queries/admin-finance-payables";
import {
  listAdminReceivables,
  loadAdminReceivablesSummary,
} from "@/lib/db/queries/admin-finance-receivables";
import { listClients } from "@/lib/db/queries/clients";
import { listReferralPartners } from "@/lib/db/queries/referral-partners";
import { getFinancialSettings } from "@/lib/db/queries/financial-settings";
import { AdminFinancialSettingsPanel } from "@/components/domain/AdminFinancialSettingsPanel";
import { AdminAccountsPayablePanel } from "@/components/domain/AdminAccountsPayablePanel";
import { listAccountsPayable } from "@/lib/db/queries/accounts-payable";
import { loadRealCashFlowSummary } from "@/lib/db/queries/real-cash-flow-summary";
import { loadDreCompetenceSummary } from "@/lib/db/queries/dre-competence-summary";
import { listFinancialLiabilities } from "@/lib/db/queries/financial-liabilities";
import { AdminFinancialLiabilitiesPanel } from "@/components/domain/AdminFinancialLiabilitiesPanel";
import { calendarDateLocalToday } from "@/lib/utils/calendar-date";
import { resolveAdminFinanceNavigation } from "@/lib/utils/admin-finance-navigation";
import { AdminFinanceSectionNav } from "@/components/domain/AdminFinanceSectionNav";
import { AdminFinancePagarSubNav } from "@/components/domain/AdminFinancePagarSubNav";
import { AdminFinanceOverviewPanel } from "@/components/domain/AdminFinanceOverviewPanel";
import { buildFinanceOverviewAlerts } from "@/lib/utils/admin-finance-overview-alerts";

export default async function AdminFinanceiroPage({
  searchParams,
}: {
  searchParams: Promise<{
    secao?: string;
    tab?: string;
    visao?: string;
    competencia?: string;
  }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const asOf = calendarDateLocalToday();
  const defaultCompetenceYm = asOf.slice(0, 7);
  const nav = resolveAdminFinanceNavigation(params, defaultCompetenceYm);

  if (nav.section === "visao") {
    const accountsPayablePromise = listAccountsPayable();
    const [financialSettings, dre, receivablesSummary, cashFlow, accountsPayable] =
      await Promise.all([
        getFinancialSettings(),
        loadDreCompetenceSummary(nav.competenceYm),
        loadAdminReceivablesSummary(undefined, asOf),
        accountsPayablePromise.then((rows) =>
          loadRealCashFlowSummary(
            asOf,
            undefined,
            rows,
            nav.competenceYm,
          ),
        ),
        accountsPayablePromise,
      ]);

    const alerts = buildFinanceOverviewAlerts({
      settings: financialSettings,
      competenceYm: nav.competenceYm,
      asOf,
      accountsPayable,
    });

    return (
      <>
        <PageHeader
          title="Financeiro"
          subtitle="Visão consolidada de caixa, resultado da competência e recebíveis."
        />
        <AdminFinanceSectionNav activeSection="visao" />
        <AdminFinanceOverviewPanel
          competenceYm={nav.competenceYm}
          dre={dre}
          cashFlow={cashFlow}
          receivablesSummary={receivablesSummary}
          settings={financialSettings}
          alerts={alerts}
        />
      </>
    );
  }

  if (nav.section === "configuracoes") {
    const financialSettings = await getFinancialSettings();
    return (
      <>
        <PageHeader
          title="Financeiro"
          subtitle="Base do caixa real e meta de lucro líquido mensal."
        />
        <AdminFinanceSectionNav activeSection="configuracoes" />
        <AdminFinancialSettingsPanel settings={financialSettings} />
      </>
    );
  }

  if (nav.section === "receber") {
    const [receivables, clients] = await Promise.all([
      listAdminReceivables(),
      listClients({ includeArchived: false }),
    ]);
    const clientOptions = clients.map((c) => ({ id: c.id, name: c.name }));

    return (
      <>
        <PageHeader
          title="Financeiro"
          subtitle="Cobranças de clientes: quem deve, recebido no mês e baixa com data em caixa."
        />
        <AdminFinanceSectionNav activeSection="receber" />
        <AdminFinanceReceivablesPanel
          rows={receivables.rows}
          summary={receivables.summary}
          clientOptions={clientOptions}
        />
      </>
    );
  }

  const competenceForPagar =
    nav.pagarView === "contas" ? nav.competenceYm : defaultCompetenceYm;

  if (nav.pagarView === "contas") {
    const accountsPayable = await listAccountsPayable();
    return (
      <>
        <PageHeader
          title="Financeiro"
          subtitle="Lançamentos reais em contas a pagar — único lugar para despesas novas."
        />
        <AdminFinanceSectionNav activeSection="pagar" />
        <AdminFinancePagarSubNav
          activeView="contas"
          competenceYm={nav.competenceYm}
        />
        <AdminAccountsPayablePanel
          rows={accountsPayable}
          defaultCompetenceYm={competenceForPagar}
        />
      </>
    );
  }

  if (nav.pagarView === "passivos") {
    const liabilities = await listFinancialLiabilities();
    return (
      <>
        <PageHeader
          title="Financeiro"
          subtitle="Passivos e dívidas com saldo devedor e parcelas por competência."
        />
        <AdminFinanceSectionNav activeSection="pagar" />
        <AdminFinancePagarSubNav activeView="passivos" />
        <AdminFinancialLiabilitiesPanel
          rows={liabilities}
          defaultCompetenceYm={defaultCompetenceYm}
        />
      </>
    );
  }

  const [payables, clients, partners] = await Promise.all([
    listAdminPayables(),
    listClients({ includeArchived: false }),
    listReferralPartners(),
  ]);
  const clientOptions = clients.map((c) => ({ id: c.id, name: c.name }));
  const partnerOptions = partners.map((p) => ({ id: p.id, name: p.name }));

  return (
    <>
      <PageHeader
        title="Financeiro"
        subtitle="Comissões de indicação, despesas de recebimento e saídas previstas (somente leitura nas linhas legadas Dryos)."
      />
      <AdminFinanceSectionNav activeSection="pagar" />
      <AdminFinancePagarSubNav activeView="comissoes" />
      <AdminFinancePayablesPanel
        rows={payables.rows}
        summary={payables.summary}
        clientOptions={clientOptions}
        partnerOptions={partnerOptions}
      />
    </>
  );
}