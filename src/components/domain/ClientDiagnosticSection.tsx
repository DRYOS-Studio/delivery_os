import { Edit, Plus } from "lucide-react";
import Link from "next/link";
import { ClientDiagnosticSummaryCard } from "@/components/domain/ClientDiagnosticSummaryCard";
import { DeleteDiagnosticButton } from "@/components/domain/DeleteDiagnosticButton";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { DiagnosticDetail } from "@/lib/db/queries/diagnostics";

export function ClientDiagnosticSection({
  diagnostic,
  clientId,
}: {
  diagnostic: DiagnosticDetail | null;
  clientId: string;
}): React.JSX.Element {
  return (
    <section className="mb-9">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="font-display text-lg text-ink font-semibold">
            Diagnóstico de Gestão
          </h2>
          <p className="text-xs text-mute">
            Maturidade em 13 dimensões estratégicas e operacionais
          </p>
        </div>
        <div className="flex items-center gap-2">
          {diagnostic ? (
            <>
              <Link
                href={`/clients/${clientId}/diagnostic/${diagnostic.id}/edit`}
                className="inline-flex items-center gap-1.5 rounded font-medium px-2.5 py-1.5 text-xs bg-surface text-ink hover:bg-line transition-colors"
              >
                <Edit className="w-3 h-3" strokeWidth={1.75} />
                Editar
              </Link>
              <DeleteDiagnosticButton
                diagnosticId={diagnostic.id}
                clientId={clientId}
                variant="icon"
                label="Excluir diagnóstico"
              />
              <Link
                href={`/clients/${clientId}/diagnostic/new`}
                className="inline-flex items-center gap-1.5 rounded font-medium px-2.5 py-1.5 text-xs bg-sage-bg text-sage-deep hover:bg-sage hover:text-bg transition-colors"
              >
                <Plus className="w-3 h-3" strokeWidth={1.75} />
                Novo
              </Link>
            </>
          ) : (
            <Link
              href={`/clients/${clientId}/diagnostic/new`}
              className="inline-flex items-center gap-1.5 rounded font-medium px-2.5 py-1.5 text-xs bg-sage-bg text-sage-deep hover:bg-sage hover:text-bg transition-colors"
            >
              <Plus className="w-3 h-3" strokeWidth={1.75} />
              Iniciar Diagnóstico
            </Link>
          )}
        </div>
      </div>

      {diagnostic ? (
        <ClientDiagnosticSummaryCard diagnostic={diagnostic} clientId={clientId} />
      ) : (
        <Card>
          <div className="text-center py-4 space-y-2">
            <p className="text-sm text-mute">
              Nenhum diagnóstico de gestão registrado para este cliente.
            </p>
            <div>
              <Link href={`/clients/${clientId}/diagnostic/new`}>
                <Button variant="ghost" className="text-xs">
                  + Iniciar Diagnóstico de 13 Dimensões
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      )}
    </section>
  );
}