import { DryosBrandMark } from "@/components/brand/DryosBrandMark";
import { LoginForm } from "@/components/auth/LoginForm";
import { safeRedirectPath } from "@/lib/utils/safe-redirect";

type SearchParams = Promise<{ redirectTo?: string; error?: string }>;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { redirectTo, error } = await searchParams;
  const safeRedirectTo = safeRedirectPath(redirectTo);

  return (
    <main className="min-h-screen flex items-center justify-center bg-bg p-7">
      <div className="w-full max-w-sm bg-card border border-line rounded shadow-sm p-7">
        <div className="flex items-center gap-3 mb-2">
          <DryosBrandMark />
          <h1 className="font-display text-2xl text-ink">DRYOS Studio</h1>
        </div>
        <p className="font-mono text-xs text-mute mb-6">
          — entre com e-mail e senha
        </p>
        <LoginForm redirectTo={safeRedirectTo} initialError={error} />
      </div>
    </main>
  );
}
