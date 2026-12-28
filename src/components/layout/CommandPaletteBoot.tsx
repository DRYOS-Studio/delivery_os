import { CommandPaletteProvider } from "@/components/command/CommandPalette";
import { getProfile } from "@/lib/auth/server";

export async function CommandPaletteBoot({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.JSX.Element> {
  const profile = await getProfile();
  const enabled = Boolean(profile && profile.role !== "partner");
  const isAdmin = profile?.role === "admin";
  return (
    <CommandPaletteProvider enabled={enabled} isAdmin={isAdmin}>
      {children}
    </CommandPaletteProvider>
  );
}