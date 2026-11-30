import { DETAIL_SECTION } from "@/games/wow-forever/components/food/detail/detailStyles";

const CHIPS = 6;
const SECTIONS = 3;
const ROWS = 3;

/** The faction and level row, the material strip and a few material sections, while the data loads. */
export default function FarmSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-hidden data-testid="farm-skeleton">
      <div className="space-y-2">
        <div className="flex items-end gap-3">
          <div className="h-[54px] w-44 rounded-lg bg-muted sm:h-[46px]" />
          <div className="h-16 w-28 rounded-md bg-muted" />
        </div>
        <div className="h-4 w-64 rounded bg-muted" />
      </div>
      <div className="h-4 w-40 rounded bg-muted" />
      <div className="flex gap-2 overflow-hidden sm:flex-wrap">
        {Array.from({ length: CHIPS }, (_, i) => (
          <div key={i} className="h-11 w-40 shrink-0 rounded-full border bg-card" />
        ))}
      </div>
      {Array.from({ length: SECTIONS }, (_, i) => (
        <div key={i} className={DETAIL_SECTION}>
          <div className="h-7 w-48 rounded bg-muted" />
          <div className="h-5 w-full max-w-md rounded bg-muted" />
          {Array.from({ length: ROWS }, (_, row) => (
            <div key={row} className="h-12 rounded bg-muted" />
          ))}
        </div>
      ))}
    </div>
  );
}
