"use client";

import { ExternalLink, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  archiveClientWebProfileAction,
  createClientWebProfileAction,
  updateClientWebProfileAction,
} from "@/lib/actions/client-web-profiles";
import type { ClientWebProfileRow } from "@/lib/db/queries/client-web-profiles";
import {
  clientWebProfileHref,
  clientWebProfileKindLabel,
} from "@/lib/utils/client-web-profile-display";
import { CLIENT_WEB_PROFILE_KINDS } from "@/lib/validators/client-web-profile";

type Props = {
  clientId: string;
  profiles: ClientWebProfileRow[];
  isAdmin: boolean;
};

const inputCn =
  "w-full rounded border border-line bg-cream-paper px-3 py-2 text-sm text-ink disabled:opacity-50";

export function ClientWebProfilesSection({
  clientId,
  profiles,
  isAdmin,
}: Props): React.JSX.Element {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  if (profiles.length === 0 && !isAdmin) return <></>;

  async function onCreate(formData: FormData) {
    setBusy(true);
    setError(null);
    const res = await createClientWebProfileAction(clientId, formData);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    formRef.current?.reset();
    router.refresh();
  }

  async function onUpdate(profileId: string, formData: FormData) {
    setBusy(true);
    setError(null);
    const res = await updateClientWebProfileAction(profileId, clientId, formData);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setEditingId(null);
    router.refresh();
  }

  async function onArchive(profileId: string) {
    setBusy(true);
    setError(null);
    const res = await archiveClientWebProfileAction(profileId, clientId);
    setBusy(false);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  const grouped = CLIENT_WEB_PROFILE_KINDS.map((kind) => ({
    kind,
    items: profiles.filter((p) => p.kind === kind),
  })).filter((g) => g.items.length > 0);

  return (
    <section className="mb-7">
      <h2 className="font-display text-lg font-semibold text-ink mb-4">
        Site e redes sociais
      </h2>
      {profiles.length === 0 ? (
        <p className="text-sm text-mute mb-4">Nenhum link cadastrado.</p>
      ) : (
        <div className="space-y-4 mb-4">
          {grouped.map((group) => (
            <div
              key={group.kind}
              className="bg-card border border-line rounded p-4"
            >
              <h3 className="font-mono text-[10px] uppercase tracking-wide text-mute mb-3">
                {clientWebProfileKindLabel(group.kind)}
              </h3>
              <ul className="space-y-2">
                {group.items.map((p) => {
                  const href = clientWebProfileHref(p.url, p.kind);
                  const isEditing = editingId === p.id;
                  return (
                    <li
                      key={p.id}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 border-t border-line/60 first:border-t-0 first:pt-0 pt-2"
                    >
                      {isEditing && isAdmin ? (
                        <form
                          className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2"
                          action={(fd) => onUpdate(p.id, fd)}
                        >
                          <input type="hidden" name="kind" value={p.kind} />
                          <input
                            className={inputCn}
                            name="url"
                            defaultValue={p.url}
                            required
                          />
                          <input
                            className={inputCn}
                            name="label"
                            defaultValue={p.label ?? ""}
                            placeholder="Rótulo opcional"
                          />
                          <div className="flex gap-2">
                            <Button type="submit" variant="sage" disabled={busy}>
                              Salvar
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() => setEditingId(null)}
                            >
                              Cancelar
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-sm text-oak hover:underline truncate"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                            <span className="truncate">
                              {p.label ? `${p.label} — ${p.url}` : p.url}
                            </span>
                          </a>
                          {isAdmin && (
                            <div className="flex gap-2 shrink-0">
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setEditingId(p.id)}
                                disabled={busy}
                              >
                                Editar
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() => onArchive(p.id)}
                                disabled={busy}
                              >
                                <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                              </Button>
                            </div>
                          )}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
      {isAdmin && (
        <form ref={formRef} action={onCreate} className="space-y-3 max-w-xl">
          <p className="font-mono text-[10px] uppercase tracking-wide text-mute">
            Adicionar link
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              name="kind"
              className={inputCn}
              defaultValue="website"
              required
            >
              {CLIENT_WEB_PROFILE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {clientWebProfileKindLabel(k)}
                </option>
              ))}
            </select>
            <input
              className={inputCn}
              name="url"
              placeholder="URL ou @handle"
              required
            />
            <input
              className={inputCn}
              name="label"
              placeholder="Rótulo opcional"
            />
          </div>
          {error && (
            <p className="text-sm text-critical">{error}</p>
          )}
          <Button type="submit" variant="sage" disabled={busy}>
            Adicionar
          </Button>
        </form>
      )}
    </section>
  );
}