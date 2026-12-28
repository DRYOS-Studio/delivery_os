export default function ClientsListLoading() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Carregando">
      <div className="h-8 w-48 bg-surface rounded mb-6" />
      <div className="h-10 w-full max-w-md bg-surface rounded mb-4" />
      <div className="space-y-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-14 bg-surface rounded border border-line" />
        ))}
      </div>
    </div>
  );
}