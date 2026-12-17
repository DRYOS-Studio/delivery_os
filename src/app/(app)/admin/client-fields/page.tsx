import { ClientCustomFieldsCatalog } from "@/components/domain/ClientCustomFieldsCatalog";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireAdmin } from "@/lib/auth/server";
import { listClientCustomFieldDefinitionsForAdmin } from "@/lib/db/queries/client-custom-fields";

export default async function Page(): Promise<React.JSX.Element> {
  await requireAdmin();
  let fields: Awaited<ReturnType<typeof listClientCustomFieldDefinitionsForAdmin>> = [];
  try {
    fields = await listClientCustomFieldDefinitionsForAdmin({ includeArchived: true });
  } catch {
    /* migration ainda não aplicada em dev */
  }

  return (
    <>
      <PageHeader
        title="Campos do cliente"
        subtitle="Defina campos personalizados para cadastro, ficha e autocadastro — sem deploy por campo."
      />
      <ClientCustomFieldsCatalog fields={fields} />
    </>
  );
}