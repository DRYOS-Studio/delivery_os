import { notFound } from "next/navigation";
import { ClientIdentitySection } from "@/components/domain/ClientIdentitySection";
import { ClientCustomFieldsSection } from "@/components/domain/ClientCustomFieldsSection";
import { ClientWebProfilesSection } from "@/components/domain/ClientWebProfilesSection";
import { getProfile } from "@/lib/auth/server";
import { listClientWebProfiles } from "@/lib/db/queries/client-web-profiles";
import { listClientCustomFieldEntriesForClient } from "@/lib/db/queries/client-custom-fields";
import { getClient } from "@/lib/db/queries/clients";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const [client, profile, webProfiles, customEntries] = await Promise.all([
    getClient(id),
    getProfile(),
    listClientWebProfiles(id),
    listClientCustomFieldEntriesForClient(id).catch(() => []),
  ]);
  if (!client) notFound();
  const isAdmin = profile?.role === "admin";
  return (
    <>
      <ClientIdentitySection client={client} isAdmin={isAdmin} />
      <ClientCustomFieldsSection entries={customEntries} isAdmin={isAdmin} />
      <ClientWebProfilesSection
        clientId={id}
        profiles={webProfiles}
        isAdmin={isAdmin}
      />
    </>
  );
}
