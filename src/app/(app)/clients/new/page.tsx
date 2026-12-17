import { ClientForm } from "@/components/domain/ClientForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { listActiveClientCustomFieldDefinitions } from "@/lib/db/queries/client-custom-fields";

export default async function Page() {
  let customFieldDefinitions: Awaited<
    ReturnType<typeof listActiveClientCustomFieldDefinitions>
  > = [];
  try {
    customFieldDefinitions = await listActiveClientCustomFieldDefinitions();
  } catch {
    /* migration */
  }
  return (
    <>
      <PageHeader
        title="Novo cliente"
        subtitle="Cadastre um Cliente pra associar Operações e Pessoas."
      />
      <ClientForm mode="create" customFieldDefinitions={customFieldDefinitions} />
    </>
  );
}
