import { redirect } from "next/navigation";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Rota legada — redireciona para o canônico `/diagnostic` (307). */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<never> {
  const { id } = await params;
  if (!UUID_RE.test(id)) redirect("/clients");
  redirect(`/clients/${id}/diagnostic`);
}