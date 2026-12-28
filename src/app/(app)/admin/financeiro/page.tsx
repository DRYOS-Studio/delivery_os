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

type TabKey = "receber" | "pagar";

const TABS: TabDef<TabKey>[] = [
  { key: "receber", label: "Contas a receber" },
  { key: "pagar", label: "Contas a pagar" },
];

function parseTab(raw: string | undefined): TabKey {
  if (raw === "pagar") return "pagar";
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

  const [receivables, payables, clients, partners, financialSettings] =
    await Promise.all([
      listAdminReceivables(),
      listAdminPayables(),
      listClients({ includeArchived: false }),
      listReferralPartners(),
      getFinancialSettings(),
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
      {tab === "receber" ? (
        <AdminFinanceReceivablesPanel
          rows={receivables.rows}
          summary={receivables.summary}
          clientOptions={clientOptions}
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