import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import { TASK_FILES_BUCKET, safeDownloadName } from "@/lib/tasks/task-files";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** URL assinada curta: o arquivo (até 5 MB) não passa pelo corpo da função (limite ~4,5 MB na Vercel). */
const SIGNED_URL_TTL_SECONDS = 60;
const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * Download autenticado de arquivo privado de tarefa (DRY-291). Metadados e assinatura usam a
 * sessão do usuário (RLS + policies do Storage); o arquivo precisa estar verificado e pertencer
 * à tarefa da URL. A URL assinada expira em 60 s e força download como anexo.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ tid: string; fid: string }> },
): Promise<NextResponse> {
  const profile = await getProfile().catch(() => null);
  if (!profile) return new NextResponse("Unauthorized", { status: 401, headers: NO_STORE });
  if (profile.role === "partner") return new NextResponse("Not found", { status: 404, headers: NO_STORE });
  const { tid, fid } = await params;
  if (!UUID_RE.test(tid) || !UUID_RE.test(fid)) return new NextResponse("Bad request", { status: 400, headers: NO_STORE });

  const supabase = await createServer();
  const { data: file, error } = await supabase
    .from("task_files")
    .select("id, task_id, storage_path, filename, verified_at")
    .eq("id", fid)
    .eq("task_id", tid)
    .maybeSingle();
  if (error) return new NextResponse("Erro", { status: 500, headers: NO_STORE });
  if (!file || file.verified_at === null || file.storage_path !== `${tid}/${fid}`) {
    return new NextResponse("Not found", { status: 404, headers: NO_STORE });
  }
  const { data: signed, error: signErr } = await supabase.storage
    .from(TASK_FILES_BUCKET)
    .createSignedUrl(file.storage_path, SIGNED_URL_TTL_SECONDS, { download: safeDownloadName(file.filename) });
  if (signErr || !signed?.signedUrl) {
    return new NextResponse("Não foi possível gerar o download.", { status: 500, headers: NO_STORE });
  }
  const res = NextResponse.redirect(signed.signedUrl, 302);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
