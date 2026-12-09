"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  addChecklistItemAction,
  addDesignReferenceAction,
  createDeliveryVersionAction,
  registerDeliveryVersionByLinkAction,
  decideDesignReviewAction,
  deleteChecklistItemAction,
  deleteDesignReferenceAction,
  submitDesignReviewAction,
  toggleChecklistItemAction,
} from "@/lib/actions/design-workbench";
import type { ActionResult } from "@/lib/actions/_types";
import type { WorkbenchChecklistItem, WorkbenchFile, WorkbenchReference, WorkbenchVersion } from "@/lib/db/queries/design-workbench";
import { TASK_FILE_ACCEPT, formatFileSize } from "@/lib/tasks/task-files";
import { uploadTaskFilesFromBrowser } from "@/lib/tasks/upload-client";
import { formatDateTimeBR } from "@/lib/utils/date";

const inputCn = "w-full min-w-0 bg-card border border-line rounded px-3 py-2 text-sm text-ink-soft focus:outline-none focus:border-line-strong disabled:opacity-50";

function useRun() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  async function run<T>(fn: () => Promise<ActionResult<T>>, okText: string): Promise<boolean> {
    setBusy(true);
    setMessage(null);
    let res: ActionResult<T>;
    try { res = await fn(); } catch { res = { ok: false, error: "Sem resposta do servidor. Tente de novo." }; }
    setBusy(false);
    if (!res.ok) { setMessage({ kind: "error", text: res.error }); return false; }
    setMessage({ kind: "ok", text: okText });
    router.refresh();
    return true;
  }
  return { busy, message, setMessage, run };
}

function Notice({ message }: { message: { kind: "ok" | "error"; text: string } | null }) {
  if (!message) return null;
  return (
    <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "text-critical text-xs" : "text-ok text-xs"}>
      {message.text}
    </p>
  );
}

export function fileHref(taskId: string, fileId: string): string {
  return `/api/tasks/${taskId}/files/${fileId}`;
}

export function FileLink({ taskId, file }: { taskId: string; file: WorkbenchFile }) {
  return (
    <a href={fileHref(taskId, file.id)} className="inline-flex max-w-full min-w-0 items-center gap-1 text-oak hover:underline break-all text-sm" download>
      {file.filename}
      <span className="font-mono text-[10px] text-mute shrink-0">{formatFileSize(file.sizeBytes)}</span>
    </a>
  );
}

function DeliveryMaterial({ taskId, version }: { taskId: string; version: WorkbenchVersion }) {
  const safeUrl = version.deliveryUrl && /^https?:\/\/[^\s<>"]+$/i.test(version.deliveryUrl) ? version.deliveryUrl : null;
  return <>
    {version.file ? <FileLink taskId={taskId} file={version.file} /> : null}
    {safeUrl ? <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="block text-sm text-oak hover:underline break-all">{safeUrl}</a> : null}
    {version.deliveryDescription ? <p className="text-sm text-ink-soft whitespace-pre-wrap break-words">{version.deliveryDescription}</p> : null}
    {!version.file && !safeUrl && !version.deliveryDescription ? <p className="text-xs text-mute">Arquivo indisponível.</p> : null}
  </>;
}

export function DeliveriesPanel({ taskId, versions, canWrite }: { taskId: string; versions: WorkbenchVersion[]; canWrite: boolean }) {
  const { busy, message, setMessage, run } = useRun();
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [deliveryUrl, setDeliveryUrl] = useState("");
  const [deliveryDescription, setDeliveryDescription] = useState("");
  const [linkNote, setLinkNote] = useState("");
  const current = versions.find((v) => v.isCurrent) ?? null;
  const history = versions.filter((v) => !v.isCurrent);

  async function upload() {
    if (!file) { setMessage({ kind: "error", text: "Escolha um arquivo." }); return; }
    const sent = await run(async () => {
      const up = await uploadTaskFilesFromBrowser(taskId, "delivery", null, [file]);
      if (!up.ok) return { ok: false, error: up.error };
      const id = up.ids[0];
      if (!id) return { ok: false, error: "Arquivo não confirmado." };
      return createDeliveryVersionAction(taskId, id, note);
    }, "Nova versão registrada. Aprovação anterior, se havia, foi invalidada.");
    if (sent) { setFile(null); setNote(""); }
  }

  async function submitLink() {
    const url = deliveryUrl.trim();
    if (!url) { setMessage({ kind: "error", text: "Informe o link da pasta ou do arquivo (http/https)." }); return; }
    const sent = await run(
      () => registerDeliveryVersionByLinkAction(taskId, url, deliveryDescription, linkNote),
      "Versão registrada e enviada para revisão.",
    );
    if (sent) { setDeliveryUrl(""); setDeliveryDescription(""); setLinkNote(""); }
  }

  return (
    <div className="bg-card border border-line rounded p-4 space-y-3">
      <h2 className="font-display text-base font-semibold text-ink">Entregas</h2>
      {current ? (
        <div className="border border-line rounded p-3 bg-surface/50 space-y-1">
          <p className="font-mono text-[10px] uppercase text-mute">Versão atual · v{current.versionNo}</p>
          <DeliveryMaterial taskId={taskId} version={current} />
          <p className="font-mono text-[10px] text-mute-soft">{current.authorName ?? "Perfil interno"} · {formatDateTimeBR(current.createdAt)}</p>
          {current.note ? <p className="text-sm text-ink-soft whitespace-pre-wrap break-words">{current.note}</p> : null}
        </div>
      ) : (
        <p className="text-sm text-mute">Nenhuma entrega enviada ainda.</p>
      )}
      {canWrite ? (
        <div className="space-y-4">
          <div className="space-y-2 border border-line rounded p-3 bg-surface/30">
            <p className="font-mono text-[10px] text-mute uppercase">Entregar por link (Google Drive etc.)</p>
            <input
              aria-label="Link da entrega"
              value={deliveryUrl}
              onChange={(e) => setDeliveryUrl(e.target.value)}
              placeholder="https://drive.google.com/…"
              maxLength={2000}
              className={inputCn}
              disabled={busy}
            />
            <textarea
              aria-label="Descrição da entrega (opcional)"
              value={deliveryDescription}
              onChange={(e) => setDeliveryDescription(e.target.value)}
              maxLength={5000}
              rows={2}
              placeholder="Descrição opcional do material na pasta"
              className={inputCn}
              disabled={busy}
            />
            <textarea
              value={linkNote}
              onChange={(e) => setLinkNote(e.target.value)}
              maxLength={2000}
              rows={2}
              placeholder="O que mudou nesta versão (opcional)"
              className={inputCn}
              disabled={busy}
            />
            <Button size="sm" variant="sage" onClick={submitLink} disabled={busy || !deliveryUrl.trim()}>{busy ? "Enviando…" : "Enviar para revisão com link"}</Button>
          </div>
          <div className="space-y-2">
            <label className="block font-mono text-[10px] text-mute uppercase" htmlFor={`delivery-${taskId}`}>Ou enviar arquivo (até 5 MB)</label>
            <input id={`delivery-${taskId}`} type="file" accept={TASK_FILE_ACCEPT} disabled={busy} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full min-w-0 text-xs" />
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={2} placeholder="O que mudou nesta versão (opcional)" className={inputCn} disabled={busy} />
            <Button size="sm" onClick={upload} disabled={busy || !file}>{busy ? "Enviando…" : "Enviar versão com arquivo"}</Button>
          </div>
        </div>
      ) : null}
      <Notice message={message} />
      {history.length > 0 ? (
        <details>
          <summary className="cursor-pointer text-xs text-mute">Versões anteriores ({history.length})</summary>
          <ul className="mt-2 space-y-2">
            {history.map((v) => (
              <li key={v.id} className="text-xs space-y-0.5">
                <span className="font-mono text-mute">v{v.versionNo} · {formatDateTimeBR(v.createdAt)} · {v.authorName ?? "Perfil interno"}</span>
                <DeliveryMaterial taskId={taskId} version={v} />
                {v.note ? <p className="text-sm text-ink-soft whitespace-pre-wrap break-words">{v.note}</p> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

export function ReviewPanel(props: {
  taskId: string; status: string; currentVersionId: string | null; approvedVersionId: string | null;
  canSubmit: boolean; canDecide: boolean; reviewerName: string | null;
}) {
  const { busy, message, run } = useRun();
  const [reason, setReason] = useState("");
  const inReview = props.status === "review";
  const approvedCurrent = props.approvedVersionId !== null && props.approvedVersionId === props.currentVersionId;
  return (
    <div className="bg-card border border-line rounded p-4 space-y-3">
      <h2 className="font-display text-base font-semibold text-ink">Revisão interna</h2>
      <p className="text-xs text-mute">Revisor: {props.reviewerName ?? "Perfil interno"}. Aprovação do cliente fica fora desta etapa.</p>
      {approvedCurrent ? <p className="text-sm text-ok">Versão atual aprovada.</p> : null}
      {!inReview && props.canSubmit && !approvedCurrent ? (
        <Button size="sm" variant="sage" disabled={busy || !props.currentVersionId} onClick={() => run(() => submitDesignReviewAction(props.taskId), "Enviada para revisão.")}>
          Enviar para revisão
        </Button>
      ) : null}
      {!props.currentVersionId ? <p className="text-xs text-mute">Envie uma entrega para pedir revisão.</p> : null}
      {inReview && props.canDecide && props.currentVersionId ? (
        <div className="space-y-2">
          <label htmlFor={`reason-${props.taskId}`} className="block font-mono text-[10px] text-mute uppercase">Motivo (obrigatório)</label>
          <textarea id={`reason-${props.taskId}`} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={2000} className={inputCn} disabled={busy} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="sage" disabled={busy || reason.trim().length < 2} onClick={async () => {
              if (await run(() => decideDesignReviewAction(props.taskId, props.currentVersionId ?? "", "approved", reason), "Versão aprovada.")) setReason("");
            }}>Aprovar versão atual</Button>
            <Button size="sm" variant="ghost" disabled={busy || reason.trim().length < 2} onClick={async () => {
              if (await run(() => decideDesignReviewAction(props.taskId, props.currentVersionId ?? "", "changes_requested", reason), "Ajustes solicitados.")) setReason("");
            }}>Solicitar ajustes</Button>
          </div>
        </div>
      ) : null}
      {inReview && !props.canDecide ? <p className="text-xs text-mute">Aguardando decisão do revisor.</p> : null}
      <Notice message={message} />
    </div>
  );
}

export function ReferencesPanel({ taskId, references, files, canWrite, currentUserId, isAdmin }: {
  taskId: string; references: WorkbenchReference[]; files: WorkbenchFile[]; canWrite: boolean; currentUserId: string; isAdmin: boolean;
}) {
  const { busy, message, setMessage, run } = useRun();
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  return (
    <div className="bg-card border border-line rounded p-4 space-y-3">
      <h2 className="font-display text-base font-semibold text-ink">Referências</h2>
      {references.length === 0 && files.length === 0 ? <p className="text-sm text-mute">Nenhuma referência.</p> : null}
      <ul className="space-y-1.5">
        {references.map((r) => (
          <li key={r.id} className="flex items-start justify-between gap-2 min-w-0">
            <a href={r.url} target="_blank" rel="noopener noreferrer nofollow" className="text-sm text-oak hover:underline break-all min-w-0">{r.label}</a>
            {canWrite && (r.createdBy === currentUserId || isAdmin) ? (
              <button type="button" className="shrink-0 text-[11px] text-critical" disabled={busy} onClick={() => run(() => deleteDesignReferenceAction(taskId, r.id), "Referência removida.")}>Remover</button>
            ) : null}
          </li>
        ))}
        {files.map((f) => <li key={f.id}><FileLink taskId={taskId} file={f} /></li>)}
      </ul>
      {canWrite ? (
        <div className="space-y-2 border-t border-line pt-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input aria-label="Nome da referência" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Nome" maxLength={200} className={inputCn} disabled={busy} />
            <input aria-label="Link http ou https" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" maxLength={2000} className={inputCn} disabled={busy} />
          </div>
          <Button size="sm" variant="ghost" disabled={busy || !url || !label} onClick={async () => {
            if (await run(() => addDesignReferenceAction(taskId, url, label), "Referência adicionada.")) { setUrl(""); setLabel(""); }
          }}>Adicionar link</Button>
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label="Arquivo de referência" type="file" accept={TASK_FILE_ACCEPT} disabled={busy} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="min-w-0 text-xs" />
            <Button size="sm" variant="ghost" disabled={busy || !file} onClick={async () => {
              if (!file) { setMessage({ kind: "error", text: "Escolha um arquivo." }); return; }
              const ok = await run(async () => {
                const up = await uploadTaskFilesFromBrowser(taskId, "reference", null, [file]);
                return up.ok ? { ok: true as const, data: up.ids } : { ok: false as const, error: up.error };
              }, "Arquivo de referência enviado.");
              if (ok) setFile(null);
            }}>Enviar arquivo</Button>
          </div>
        </div>
      ) : null}
      <Notice message={message} />
    </div>
  );
}

export function ChecklistPanel({ taskId, items, canWrite }: { taskId: string; items: WorkbenchChecklistItem[]; canWrite: boolean }) {
  const { busy, message, run } = useRun();
  const [label, setLabel] = useState("");
  const done = items.filter((i) => i.done).length;
  return (
    <div className="bg-card border border-line rounded p-4 space-y-3">
      <h2 className="font-display text-base font-semibold text-ink">Checklist <span className="font-mono text-[11px] text-mute">{done}/{items.length}</span></h2>
      <ul className="space-y-1.5">
        {items.map((i) => (
          <li key={i.id} className="flex items-start gap-2 min-w-0">
            <input id={`chk-${i.id}`} type="checkbox" checked={i.done} disabled={!canWrite || busy} onChange={(e) => run(() => toggleChecklistItemAction(taskId, i.id, e.target.checked), "Checklist atualizado.")} className="mt-1" />
            <label htmlFor={`chk-${i.id}`} className={`text-sm break-words min-w-0 flex-1 ${i.done ? "line-through text-mute" : "text-ink-soft"}`}>{i.label}</label>
            {canWrite ? <button type="button" className="text-[11px] text-critical shrink-0" disabled={busy} onClick={() => run(() => deleteChecklistItemAction(taskId, i.id), "Item removido.")}>Remover</button> : null}
          </li>
        ))}
      </ul>
      {canWrite ? (
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => addChecklistItemAction(taskId, label), "Item adicionado.")) setLabel(""); }}>
          <input aria-label="Novo item do checklist" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={300} className={inputCn} disabled={busy} placeholder="Novo item" />
          <Button size="sm" type="submit" disabled={busy || !label.trim()}>Adicionar</Button>
        </form>
      ) : null}
      <Notice message={message} />
    </div>
  );
}
