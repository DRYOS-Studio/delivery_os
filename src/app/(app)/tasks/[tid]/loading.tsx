export default function TaskDetailLoading() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Carregando tarefa">
      <div className="h-3 w-20 bg-surface rounded mb-3" />
      <div className="h-8 w-3/4 max-w-lg bg-surface rounded mb-4" />
      <div className="h-40 bg-surface rounded border border-line" />
    </div>
  );
}