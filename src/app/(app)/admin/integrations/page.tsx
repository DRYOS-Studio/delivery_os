import { AdminTaskWebhookIntegrationsPanel } from "@/components/domain/AdminTaskWebhookIntegrationsPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireAdmin } from "@/lib/auth/server";
import {
  listRecentTaskWebhookDeliveries,
  listTaskWebhookDestinations,
} from "@/lib/db/queries/task-webhook-destinations";

export default async function Page() {
  await requireAdmin();

  let destinations: Awaited<ReturnType<typeof listTaskWebhookDestinations>> = [];
  let deliveries: Awaited<ReturnType<typeof listRecentTaskWebhookDeliveries>> = [];
  try {
    [destinations, deliveries] = await Promise.all([
      listTaskWebhookDestinations(),
      listRecentTaskWebhookDeliveries(40),
    ]);
  } catch {
    /* migration ainda não aplicada em dev */
  }

  return (
    <>
      <PageHeader
        title="Configurações · Integrações"
        subtitle="Webhooks de saída para eventos de tarefa (tempo real via fila)."
      />
      <AdminTaskWebhookIntegrationsPanel
        destinations={destinations}
        deliveries={deliveries}
      />
    </>
  );
}