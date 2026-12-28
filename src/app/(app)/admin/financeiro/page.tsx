import { AdminFinancePayablesPanel } from "@/components/domain/AdminFinancePayablesPanel";
import { AdminFinanceReceivablesPanel } from "@/components/domain/AdminFinanceReceivablesPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { TabsNav, type TabDef } from "@/components/ui/TabsNav";
import { requireAdmin } from "@/lib/auth/server";
import { listAdminPayables } from "@/lib/db/queries/admin-finance-payables";
import { listAdminReceivables } from "@/lib/db/queries/admin-finance-receivables";
import { listClients } from "@/lib/db/queries/clients";
import { listReferralPartners } from "@/lib/db/queries/referral-partners";
import { getFinancialSettings } from "@/lib/db/queries/financial-settings";
import { AdminFinancialSettingsPanel } from "@/components/domain/AdminFinancialSettingsPanel";
import { AdminAccountsPayablePanel } from "@/components/domain/AdminAccountsPayablePanel";
import { AdminRealCashFlowPanel } from "@/components/domain/AdminRealCashFlowPanel";
import { listAccountsPayable } from "@/lib/db/queries/accounts-payable";
import { loadRealCashFlowSummary } from "@/lib/db/queries/real-cash-flow-summary";
import { loadDreCompetenceSummary } from "@/lib/db/queries/dre-competence-summary";
import { listFinancialLiabilities } from "@/lib/db/queries/financial-liabilities";
import { AdminFinanceClarityPanel } from "@/components/domain/AdminFinanceClarityPanel";
import { AdminFinancialLiabilitiesPanel } from "@/components/domain/AdminFinancialLiabilitiesPanel";
import { calendarDateLocalToday } from "@/lib/utils/calendar-date";

type TabKey = "receber" | "pagar-real" | "pagar";

const TABS: TabDef<TabKey>[] = [
  { key: "receber", label: "Contas a receber" },
  { key: "pagar-real", label: "Contas a pagar" },
  { key: "pagar", label: "Projeção de saídas" },
];

function parseTab(raw: string | undefined): TabKey {
  if (raw === "pagar") return "pagar";
  if (raw === "pagar-real") return "pagar-real";
  return "receber";
}

export default async function AdminFinanceiroPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireAdmin();
  const { tab: tabRaw } = await searchParams;
  const tab = parseTab(tabRaw);

  const asOf = calendarDateLocalToday();
  const defaultCompetenceYm = asOf.slice(0, 7);

  const [
    receivables,
    payables,
    clients,
    partners,
    financialSettings,
    accountsPayable,
    cashFlow,
    dre,
    liabilities,
  ] = await Promise.all([
    listAdminReceivables(),
    listAdminPayables(),
    listClients({ includeArchived: false }),
    listReferralPartners(),
    getFinancialSettings(),
    listAccountsPayable(),
    loadRealCashFlowSummary(asOf),
    loadDreCompetenceSummary(defaultCompetenceYm),
    listFinancialLiabilities(),
  ]);

  const clientOptions = clients.map((c) => ({ id: c.id, name: c.name }));
  const partnerOptions = partners.map((p) => ({ id: p.id, name: p.name }));

  return (
    <>
      <PageHeader
        title="Financeiro"
        subtitle="Caixa consolidado: cobranças de clientes e saídas (comissões e contas Dryos)."
      />
      <TabsNav
        tabs={TABS}
        activeTab={tab}
        basePath="/admin/financeiro"
        searchParamName="tab"
      />
      <AdminFinancialSettingsPanel settings={financialSettings} />
      <AdminFinanceClarityPanel dre={dre} cashFlow={cashFlow} />
      <AdminRealCashFlowPanel
        summary={cashFlow}
        initialCashBalance={financialSettings.initialCashBalance}
        initialCashDate={financialSettings.initialCashDate}
      />
      <AdminFinancialLiabilitiesPanel
        rows={liabilities}
        defaultCompetenceYm={defaultCompetenceYm}
      />
      {tab === "receber" ? (
        <AdminFinanceReceivablesPanel
          rows={receivables.rows}
          summary={receivables.summary}
          clientOptions={clientOptions}
        />
      ) : tab === "pagar-real" ? (
        <AdminAccountsPayablePanel
          rows={accountsPayable}
          defaultCompetenceYm={defaultCompetenceYm}
        />
      ) : (
        <AdminFinancePayablesPanel
          rows={payables.rows}
          summary={payables.summary}
          clientOptions={clientOptions}
          partnerOptions={partnerOptions}
        />
      )}
    </>
  );
}