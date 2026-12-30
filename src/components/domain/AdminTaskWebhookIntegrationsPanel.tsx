"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  createTaskWebhookDestinationAction,
  enqueueTaskWebhookTestAction,
  updateTaskWebhookDestinationAction,
} from "@/lib/actions/task-webhook-destinations";
import type {
  TaskWebhookDeliveryRow,
  TaskWebhookDestinationRow,
  TaskWebhookEnqueueErrorRow,
} from "@/lib/db/queries/task-webhook-destinations";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";

type Props = {
  destinations: TaskWebhookDestinationRow[];
  deliveries: TaskWebhookDeliveryRow[];
  enqueueErrors: TaskWebhookEnqueueErrorRow[];
};

function deliveryStatusPill(status: string) {
  if (status === "delivered") return "ok" as const;
  if (status === "dead") return "critical" as const;
  if (status === "failed") return "warning" as const;
  return "neutral" as const;
}

export function AdminTaskWebhookIntegrationsPanel({
  destinations,
  deliveries,
  enqueueErrors,
}: Props): React.JSX.Element {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function onCreate(formData: FormData) {
    setError(null);
    setBusyId("create");
    const res = await createTaskWebhookDestinationAction(formData);
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  async function onUpdate(formData: FormData) {
    setError(null);
    const id = String(formData.get("id") ?? "");
    setBusyId(id);
    const res = await updateTaskWebhookDestinationAction(formData);
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  async function onTest(destinationId: string) {
    setError(null);
    setBusyId(`test-${destinationId}`);
    const res = await enqueueTaskWebhookTestAction(destinationId);
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <section
        className="bg-card border border-line rounded p-4 space-y-3"
        data-testid="webhook-destinations"
      >
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold text-ink">
            Webhooks de tarefas
          </h2>
          <p className="text-sm text-mute">
            Notifique agentes externos quando tarefas forem criadas, mudarem de
            status ou forem concluídas. O segredo de assinatura só pode ser
            definido aqui — nunca é exibido depois (apenas o prefixo).
          </p>
        </div>

        {error && (
          <p className="text-sm text-critical" role="alert">
            {error}
          </p>
        )}

        <form action={onCreate} className="grid gap-3 max-w-xl border-t border-line pt-4">
          <p className="text-sm font-medium text-ink">Novo destino</p>
          <label className="text-sm grid gap-1">
            Nome
            <input
              name="name"
              required
              className="rounded border border-line bg-cream-paper px-3 py-2 text-sm"
              placeholder="COO Dryos"
            />
          </label>
          <label className="text-sm grid gap-1">
            URL HTTPS
            <input
              name="target_url"
              required
              type="url"
              className="rounded border border-line bg-cream-paper px-3 py-2 text-sm"
              placeholder="https://example.com/hooks/tasks"
            />
          </label>
          <label className="text-sm grid gap-1">
            Segredo de assinatura (mín. 16)
            <input
              name="signing_secret"
              required
              type="password"
              autoComplete="new-password"
              className="rounded border border-line bg-cream-paper px-3 py-2 text-sm"
            />
          </label>
          <EventToggles prefix="create" defaults={{ all: true, comment: false }} />
          <label className="flex items-center gap-2 text-sm">
            <input name="enabled" type="checkbox" defaultChecked />
            Ativo
          </label>
          <Button type="submit" disabled={busyId === "create"}>
            Adicionar destino
          </Button>
        </form>
      </section>

      {destinations.map((d) => (
        <section
          key={d.id}
          className="bg-card border border-line rounded p-4 space-y-3"
        >
          <form action={onUpdate} className="grid gap-3 max-w-xl">
            <input type="hidden" name="id" value={d.id} />
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display font-semibold text-ink">{d.name}</h3>
              <Pill variant={d.enabled ? "ok" : "neutral"}>
                {d.enabled ? "Ativo" : "Desligado"}
              </Pill>
              {d.signing_secret_prefix && (
                <span className="text-xs font-mono text-mute">
                  segredo: {d.signing_secret_prefix}…
                </span>
              )}
            </div>
            <label className="text-sm grid gap-1">
              Nome
              <input
                name="name"
                defaultValue={d.name}
                className="rounded border border-line bg-cream-paper px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm grid gap-1">
              URL HTTPS
              <input
                name="target_url"
                defaultValue={d.target_url}
                className="rounded border border-line bg-cream-paper px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm grid gap-1">
              Novo segredo (opcional)
              <input
                name="signing_secret"
                type="password"
                autoComplete="new-password"
                className="rounded border border-line bg-cream-paper px-3 py-2 text-sm"
                placeholder="Deixe vazio para manter o atual"
              />
            </label>
            <EventToggles
              prefix={d.id}
              defaults={{
                created: d.event_task_created,
                status: d.event_task_status_changed,
                completed: d.event_task_completed,
                comment: d.event_task_comment_added,
              }}
            />
            <label className="flex items-center gap-2 text-sm">
              <input name="enabled" type="checkbox" defaultChecked={d.enabled} />
              Ativo
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busyId === d.id}>
                Salvar
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busyId === `test-${d.id}`}
                onClick={() => void onTest(d.id)}
              >
                Enviar teste
              </Button>
            </div>
          </form>
        </section>
      ))}

      <section
        className="bg-card border border-line rounded p-4 space-y-3"
        data-testid="webhook-enqueue-errors"
      >
        <h2 className="font-display text-lg font-semibold text-ink">
          Erros de enfileiramento
        </h2>
        <p className="text-sm text-mute">
          Falhas ao gravar na fila (ex.: schema ou permissão). Não bloqueiam salvar
          a tarefa, mas impedem o evento de sair até corrigir.
        </p>
        {enqueueErrors.length === 0 ? (
          <p className="text-sm text-mute">Nenhum erro registrado.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-mute border-b border-line">
                  <th className="py-2 pr-2">Quando</th>
                  <th className="py-2 pr-2">Contexto</th>
                  <th className="py-2 pr-2">SQLSTATE</th>
                  <th className="py-2">Mensagem</th>
                </tr>
              </thead>
              <tbody>
                {enqueueErrors.map((row) => (
                  <tr key={row.id} className="border-b border-line/60">
                    <td className="py-2 pr-2 font-mono text-xs">
                      {new Date(row.created_at).toLocaleString("pt-BR")}
                    </td>
                    <td className="py-2 pr-2 font-mono text-xs">{row.context}</td>
                    <td className="py-2 pr-2 font-mono text-xs">
                      {row.sqlstate ?? "—"}
                    </td>
                    <td className="py-2 text-mute">{row.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bg-card border border-line rounded p-4 space-y-3">
        <h2 className="font-display text-lg font-semibold text-ink">
          Últimas entregas
        </h2>
        {deliveries.length === 0 ? (
          <p className="text-sm text-mute">Nenhuma entrega registrada ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-mute border-b border-line">
                  <th className="py-2 pr-2">Quando</th>
                  <th className="py-2 pr-2">Evento</th>
                  <th className="py-2 pr-2">Status</th>
                  <th className="py-2 pr-2">HTTP</th>
                  <th className="py-2">Erro</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.map((row) => (
                  <tr key={row.id} className="border-b border-line/60">
                    <td className="py-2 pr-2 font-mono text-xs">
                      {new Date(row.created_at).toLocaleString("pt-BR")}
                    </td>
                    <td className="py-2 pr-2">{row.event_type}</td>
                    <td className="py-2 pr-2">
                      <Pill variant={deliveryStatusPill(row.status)}>{row.status}</Pill>
                    </td>
                    <td className="py-2 pr-2">{row.last_http_status ?? "—"}</td>
                    <td className="py-2 text-mute truncate max-w-[12rem]">
                      {row.last_error ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function EventToggles({
  prefix,
  defaults,
}: {
  prefix: string;
  defaults:
    | { all: boolean; comment: boolean }
    | {
        created: boolean;
        status: boolean;
        completed: boolean;
        comment: boolean;
      };
}): React.JSX.Element {
  const created =
    "all" in defaults ? defaults.all : defaults.created;
  const statusChanged =
    "all" in defaults ? defaults.all : defaults.status;
  const completed =
    "all" in defaults ? defaults.all : defaults.completed;
  const comment =
    "comment" in defaults && "all" in defaults
      ? defaults.comment
      : "comment" in defaults
        ? defaults.comment
        : false;

  return (
    <fieldset className="text-sm space-y-1">
      <legend className="font-medium">Eventos</legend>
      <label className="flex gap-2">
        <input
          name="event_task_created"
          type="checkbox"
          defaultChecked={created}
        />
        task.created
      </label>
      <label className="flex gap-2">
        <input
          name="event_task_status_changed"
          type="checkbox"
          defaultChecked={statusChanged}
        />
        task.status_changed
      </label>
      <label className="flex gap-2">
        <input
          name="event_task_completed"
          type="checkbox"
          defaultChecked={completed}
        />
        task.completed
      </label>
      <label className="flex gap-2">
        <input
          name="event_task_comment_added"
          type="checkbox"
          defaultChecked={comment}
        />
        task.comment_added
      </label>
    </fieldset>
  );
}
