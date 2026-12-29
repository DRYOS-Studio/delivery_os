"use client";

export function SectionNavigationSkeleton({ title }: { title: string }) {
  return (
    <div
      className="animate-pulse"
      aria-busy="true"
      aria-live="polite"
      aria-label={`Carregando ${title}`}
    >
      <div className="h-8 w-40 bg-surface rounded mb-2" />
      <div className="h-4 w-72 max-w-full bg-surface rounded mb-8" />
      <div className="space-y-3 max-w-3xl">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-16 bg-surface rounded border border-line"
          />
        ))}
      </div>
      <p className="sr-only">{title}</p>
    </div>
  );
}