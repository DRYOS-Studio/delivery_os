export default function PartnerPortalLoading(): React.JSX.Element {
  return (
    <div className="space-y-5 pb-10 animate-pulse" aria-busy="true" aria-label="Carregando comissões">
      <div className="space-y-2">
        <div className="h-3 w-24 bg-line rounded" />
        <div className="h-8 w-48 bg-line rounded" />
      </div>
      <div className="h-28 w-full bg-line rounded-lg" />
      <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-3">
        <div className="h-24 bg-line rounded-lg" />
        <div className="h-24 bg-line rounded-lg" />
      </div>
      <div className="h-4 w-full max-w-xs bg-line rounded" />
      <div className="h-11 w-full bg-line rounded-lg" />
      <div className="space-y-2">
        <div className="h-3 w-32 bg-line rounded" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-20 w-full bg-line rounded-lg" />
        ))}
      </div>
    </div>
  );
}