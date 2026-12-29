export function OperationVisaoWorkSkeleton(): React.JSX.Element {
  return (
    <section className="mb-7 animate-pulse" aria-busy="true" aria-label="Carregando trabalho">
      <div className="h-6 w-48 bg-line/60 rounded mb-4" />
      <div className="bg-card border border-line rounded overflow-hidden">
        <div className="h-14 border-b border-line bg-surface/40" />
        <div className="h-16 border-b border-line" />
        <div className="h-16 border-b border-line" />
        <div className="h-16" />
      </div>
    </section>
  );
}