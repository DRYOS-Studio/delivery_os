import { createServer } from "@/lib/db/client";
import { resolveProfileDisplayNames, pickProfileDisplayName } from "@/lib/db/queries/profile-display-names";
import type { Database } from "@/lib/db/types";

type ReviewAction = Database["public"]["Tables"]["task_review_events"]["Row"]["action"];

export type WorkbenchFile = {
  id: string; filename: string; mimeType: string; sizeBytes: number; purpose: "comment" | "reference" | "delivery";
  commentId: string | null; uploadedBy: string; verified: boolean; createdAt: string;
};
export type WorkbenchVersion = {
  id: string; versionNo: number; isCurrent: boolean; note: string | null; createdAt: string;
  authorId: string; authorName: string | null; file: WorkbenchFile | null;
  deliveryUrl: string | null; deliveryDescription: string | null;
};
export type WorkbenchReference = { id: string; url: string; label: string; createdBy: string; createdAt: string };
export type WorkbenchChecklistItem = { id: string; label: string; done: boolean };
export type WorkbenchReviewEvent = {
  id: string; action: ReviewAction; reason: string | null; versionId: string | null;
  actorId: string; actorName: string | null; createdAt: string;
};
export type DesignWorkbenchData = {
  versions: WorkbenchVersion[];
  references: WorkbenchReference[];
  referenceFiles: WorkbenchFile[];
  checklist: WorkbenchChecklistItem[];
  reviewEvents: WorkbenchReviewEvent[];
  reviewerName: string | null;
};

type FileRow = Database["public"]["Tables"]["task_files"]["Row"];
export function mapWorkbenchFile(r: FileRow): WorkbenchFile {
  return {
    id: r.id, filename: r.filename, mimeType: r.mime_type, sizeBytes: r.size_bytes, purpose: r.purpose,
    commentId: r.comment_id, uploadedBy: r.uploaded_by, verified: r.verified_at !== null, createdAt: r.created_at,
  };
}

/** Arquivos verificados por comentário de uma tarefa (RLS: can_see_task). */
export async function listTaskCommentFiles(taskId: string): Promise<Record<string, WorkbenchFile[]>> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("task_files").select("*").eq("task_id", taskId).eq("purpose", "comment")
    .not("verified_at", "is", null).order("created_at", { ascending: true });
  if (error) throw new Error(`listTaskCommentFiles: ${error.message}`);
  const out: Record<string, WorkbenchFile[]> = {};
  for (const row of data ?? []) {
    if (!row.comment_id) continue;
    (out[row.comment_id] ??= []).push(mapWorkbenchFile(row));
  }
  return out;
}

export async function getDesignWorkbench(taskId: string, reviewerId: string | null): Promise<DesignWorkbenchData> {
  const supabase = await createServer();
  const [versions, files, references, checklist, events] = await Promise.all([
    supabase.from("task_delivery_versions").select("id, version_no, is_current, note, created_at, created_by, file_id, delivery_url, delivery_description")
      .eq("task_id", taskId).order("version_no", { ascending: false }),
    supabase.from("task_files").select("*").eq("task_id", taskId).in("purpose", ["delivery", "reference"])
      .not("verified_at", "is", null),
    supabase.from("task_design_references").select("id, url, label, created_by, created_at").eq("task_id", taskId)
      .order("created_at", { ascending: true }),
    supabase.from("task_checklist_items").select("id, label, done").eq("task_id", taskId).order("created_at", { ascending: true }),
    supabase.from("task_review_events").select("id, action, reason, version_id, actor_profile_id, created_at")
      .eq("task_id", taskId).order("created_at", { ascending: false }),
  ]);
  const firstError = versions.error ?? files.error ?? references.error ?? checklist.error ?? events.error;
  if (firstError) throw new Error(`getDesignWorkbench: ${firstError.message}`);
  const fileById = new Map((files.data ?? []).map((f) => [f.id, mapWorkbenchFile(f)]));
  const names = await resolveProfileDisplayNames([
    ...(versions.data ?? []).map((v) => v.created_by),
    ...(events.data ?? []).map((e) => e.actor_profile_id),
    ...(reviewerId ? [reviewerId] : []),
  ]);
  return {
    versions: (versions.data ?? []).map((v) => ({
      id: v.id, versionNo: v.version_no, isCurrent: v.is_current, note: v.note, createdAt: v.created_at,
      authorId: v.created_by, authorName: pickProfileDisplayName(names, v.created_by), file: v.file_id ? fileById.get(v.file_id) ?? null : null,
      deliveryUrl: v.delivery_url, deliveryDescription: v.delivery_description,
    })),
    references: (references.data ?? []).map((r) => ({ id: r.id, url: r.url, label: r.label, createdBy: r.created_by, createdAt: r.created_at })),
    referenceFiles: [...fileById.values()].filter((f) => f.purpose === "reference"),
    checklist: checklist.data ?? [],
    reviewEvents: (events.data ?? []).map((e) => ({
      id: e.id, action: e.action, reason: e.reason, versionId: e.version_id, actorId: e.actor_profile_id,
      actorName: pickProfileDisplayName(names, e.actor_profile_id), createdAt: e.created_at,
    })),
    reviewerName: reviewerId ? pickProfileDisplayName(names, reviewerId) : null,
  };
}

/** Opções de revisor: só id/nome de perfis internos com acesso real (RPC no banco). */
export async function listDesignReviewers(operationId: string, areaId: string | null): Promise<Array<{ id: string; name: string }>> {
  const supabase = await createServer();
  const { data, error } = await supabase.rpc("list_design_reviewers", { p_operation_id: operationId, p_area_id: areaId });
  if (error) throw new Error(`listDesignReviewers: ${error.message}`);
  return data ?? [];
}
