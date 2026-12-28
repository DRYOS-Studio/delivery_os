export default function OperationsListLoading() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Carregando">
      <div className="h-8 w-56 bg-surface rounded mb-6" />
      <div className="flex gap-2 mb-4">
        <div className="h-9 w-28 bg-surface rounded-full" />
        <div className="h-9 w-32 bg-surface rounded-full" />
      </div>
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-16 bg-surface rounded border border-line" />
        ))}
      </div>
    </div>
  );
}