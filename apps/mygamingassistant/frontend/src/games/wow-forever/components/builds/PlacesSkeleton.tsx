import { PLACES_SKELETON_CARDS } from "@mygamingassistant/api-client/wow/data/builds/buildsConfig";

const CARDS = Array.from({ length: PLACES_SKELETON_CARDS }, (_, i) => i);

/** "Where to go" while the item pages load. */
export default function PlacesSkeleton() {
  return (
    <div data-testid="places-skeleton" aria-busy="true" className="grid gap-4 sm:grid-cols-2">
      {CARDS.map((card) => (
        <div key={card} className="rounded-xl border bg-card p-4 space-y-2" aria-hidden>
          <div className="h-5 w-32 rounded bg-muted animate-pulse" />
          <div className="h-4 w-3/4 rounded bg-muted animate-pulse" />
          <div className="h-3 w-1/2 rounded bg-muted animate-pulse" />
        </div>
      ))}
    </div>
  );
}
