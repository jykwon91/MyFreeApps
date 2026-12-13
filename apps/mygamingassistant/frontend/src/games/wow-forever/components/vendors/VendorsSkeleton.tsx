const BAR = "rounded bg-muted animate-pulse";
const CARDS = 3;
const ROWS = 2;

/** Same shape as the loaded page: a count, a section title, then vendor cards (vendor, then items). */
export default function VendorsSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading vendors" data-testid="vendors-skeleton">
      <div className={`h-5 w-56 ${BAR}`} aria-hidden />
      <div className={`h-7 w-32 ${BAR}`} aria-hidden />
      <ul className="space-y-3" aria-hidden>
        {Array.from({ length: CARDS }, (_, i) => (
          <li key={i} className="space-y-3 rounded-xl border bg-card p-3 sm:p-4" data-testid="vendors-skeleton-card">
            <div className={`h-5 w-1/2 ${BAR}`} />
            <div className={`h-11 w-full ${BAR}`} />
            {Array.from({ length: ROWS }, (_, j) => (
              <div key={j} className="space-y-2">
                <div className={`h-5 w-2/3 ${BAR}`} />
                <div className={`h-4 w-1/2 ${BAR}`} />
                <div className={`h-4 w-1/3 ${BAR}`} />
              </div>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
