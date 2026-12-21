import { requireInternalUser } from "@/lib/auth/server";

export default async function TaskTemplatesLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.JSX.Element> {
  await requireInternalUser();
  return <>{children}</>;
}