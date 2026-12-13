import PreBisMapLink from "@/games/wow-forever/components/preBis/PreBisMapLink";
import type { PreBisItinerary } from "@mygamingassistant/api-client/wow/types/preBis/preBisItinerary";

/** Where to go, in order. Each place links to step-by-step directions on the World Map. */
export default function PreBisRoute({ route, start }: { route: readonly PreBisItinerary[]; start: string }) {
  return (
    <div className="space-y-3 text-sm">
      <p className="text-muted-foreground">
        Starts in {start} (set your hearthstone there). Ordered by straight-line distance, one continent first, so it&apos;s a sensible order,
        not a proven shortest one. Flight paths are only usable once you&apos;ve discovered them. Warlocks: Ritual of Summoning (two helpers
        and a Soul Shard) can save a group the trip to a dungeon, and your Felsteed is available from level 40 (Classic).
      </p>
      {route.map((leg, legIndex) => (
        <section key={leg.title} className="rounded-xl border bg-card p-3 space-y-1" data-testid="pre-bis-leg">
          <h3 className="font-semibold">
            {legIndex + 1}. {leg.title}
          </h3>
          <ol className="list-decimal pl-5 space-y-1">
            {leg.stops.map((stop) => (
              <li key={stop.key}>
                {stop.crossesSea ? <strong>Cross the sea (boat or zeppelin). </strong> : null}
                {stop.label}: <PreBisMapLink spot={stop.spot} />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
