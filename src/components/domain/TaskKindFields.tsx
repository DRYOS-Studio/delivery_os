"use client";

import { useEffect, useState } from "react";
import { listDesignReviewersAction } from "@/lib/actions/design-reviewers";
import type { TaskDesignFields, TaskKind } from "@/lib/db/queries/tasks";

type Props = {
  operationId: string | null;
  areaId: string | null;
  initialKind?: TaskKind;
  initialDesign?: TaskDesignFields | null;
  /** Tipo não muda depois que já existem entregas versionadas (o banco também recusa). */
  kindLocked?: boolean;
  disabled?: boolean;
};

const inputCn =
  "w-full bg-card border border-line rounded px-3 py-2 text-sm text-ink-soft placeholder:text-mute-soft focus:outline-none focus:border-line-strong disabled:opacity-50";

/** Lê os campos Geral/Design de um <form> nativo — usado pelos formulários react-hook-form. */
export function appendTaskKindFields(fd: FormData, form: HTMLFormElement | null): void {
  if (!form) return;
  const native = new FormData(form);
  for (const key of ["task_kind", "design_briefing", "design_copy", "design_format", "design_dimensions", "design_quantity", "design_reviewer_id"]) {
    const v = native.get(key);
    if (typeof v === "string") fd.set(key, v);
  }
}

export function TaskKindFields({ operationId, areaId, initialKind = "general", initialDesign = null, kindLocked = false, disabled = false }: Props): React.JSX.Element {
  const [kind, setKind] = useState<TaskKind>(initialKind);
  const [reviewers, setReviewers] = useState<Array<{ id: string; name: string }>>([]);
  const [reviewerError, setReviewerError] = useState<string | null>(null);
  const [loadingReviewers, setLoadingReviewers] = useState(false);
  const [reviewerId, setReviewerId] = useState(initialDesign?.reviewerId ?? "");

  useEffect(() => {
    if (kind !== "design" || !operationId) return;
    let active = true;
    setLoadingReviewers(true);
    listDesignReviewersAction(operationId, areaId)
      .then((res) => {
        if (!active) return;
        if (res.ok) { setReviewers(res.data); setReviewerError(null); }
        else { setReviewers([]); setReviewerError(res.error); }
      })
      .catch(() => { if (active) setReviewerError("Não foi possível carregar os revisores."); })
      .finally(() => { if (active) setLoadingReviewers(false); });
    return () => { active = false; };
  }, [kind, operationId, areaId]);

  return (
    <fieldset className="space-y-3 border border-line rounded p-3 bg-surface/40" disabled={disabled}>
      <legend className="px-1 font-mono text-[10px] text-mute uppercase tracking-wide">Tipo de tarefa</legend>
      <input type="hidden" name="task_kind" value={kind} />
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo de tarefa">
        {(["general", "design"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            disabled={disabled || (kindLocked && kind !== k)}
            onClick={() => setKind(k)}
            className={`px-3 py-1.5 rounded-pill border text-xs font-medium ${kind === k ? "bg-oak-50 border-oak text-oak" : "bg-card border-line text-mute"} disabled:opacity-50`}
          >
            {k === "general" ? "Geral" : "Design"}
          </button>
        ))}
      </div>
      {kind === "design" ? (
        <div className="space-y-3">
          <Field id="design_briefing" label="Briefing">
            <textarea id="design_briefing" name="design_briefing" required rows={4} maxLength={5000} defaultValue={initialDesign?.briefing ?? ""} className={inputCn} />
          </Field>
          <Field id="design_copy" label="Texto aprovado (copy)">
            <textarea id="design_copy" name="design_copy" required rows={3} maxLength={5000} defaultValue={initialDesign?.copy ?? ""} className={inputCn} />
          </Field>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Field id="design_format" label="Formato / entrega">
              <input id="design_format" name="design_format" required maxLength={200} defaultValue={initialDesign?.format ?? ""} placeholder="ex: carrossel Instagram" className={inputCn} />
            </Field>
            <Field id="design_dimensions" label="Dimensões">
              <input id="design_dimensions" name="design_dimensions" required maxLength={200} defaultValue={initialDesign?.dimensions ?? ""} placeholder="ex: 1080×1350" className={inputCn} />
            </Field>
            <Field id="design_quantity" label="Quantidade">
              <input id="design_quantity" name="design_quantity" type="number" required min={1} max={1000} defaultValue={initialDesign?.quantity ?? 1} className={inputCn} />
            </Field>
          </div>
          <Field id="design_reviewer_id" label="Revisor interno">
            <select id="design_reviewer_id" name="design_reviewer_id" required value={reviewerId} onChange={(e) => setReviewerId(e.target.value)} className={inputCn} disabled={disabled || !operationId || loadingReviewers}>
              <option value="">{!operationId ? "Escolha a operação primeiro" : loadingReviewers ? "Carregando…" : "Selecione…"}</option>
              {reviewers.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </Field>
          {reviewerError ? <p className="text-critical text-xs" role="alert">{reviewerError}</p> : null}
          <p className="font-mono text-[10px] text-mute-soft">
            Revisor: perfil interno com acesso a esta tarefa. Escolher alguém não concede acesso.
          </p>
        </div>
      ) : null}
    </fieldset>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-mono text-[10px] text-mute uppercase tracking-wide">
        {label}<span className="text-critical ml-1">*</span>
      </label>
      {children}
    </div>
  );
}
