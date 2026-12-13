import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import PreBisMapLink from "@/games/wow-forever/components/preBis/PreBisMapLink";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import type { PreBisItinerary } from "@mygamingassistant/api-client/wow/types/preBis/preBisItinerary";

/** Where to go, in order. Each place links to step-by-step directions on the World Map. */
interface PreBisRouteProps {
  route: readonly PreBisItinerary[];
  start: string;
  warlock: boolean;
}

export default function PreBisRoute({ route, start, warlock }: PreBisRouteProps) {
  return (
    <div className="space-y-3 text-sm">
      <p className="text-muted-foreground">
        Starts in {start} (set your hearthstone there). Ordered by straight-line distance, one continent first: a sensible order, not a
        proven shortest one. Every place below is from Classic data and may have moved in Forever. Flight paths aren&apos;t planned: take
        the ones you&apos;ve discovered.
      </p>
      {warlock ? (
        <p className="text-muted-foreground">
          Ritual of Summoning (level 20, you and 2 party members) can save a group member the trip.{" "}
          <ProvenanceBadge {...PRE_BIS_PROOF.ritual} />
        </p>
      ) : null}
      {route.map((leg, legIndex) => (
        <section key={leg.title} className="rounded-xl border bg-card p-3 space-y-1" data-testid="pre-bis-leg">
          <h3 className="font-semibold">
            {legIndex + 1}. {leg.title}
          </h3>
          <ol className="list-decimal pl-5 space-y-1">
            {leg.stops.map((stop) => (
              <li key={stop.key}>
                {stop.crossesSea ? <strong>Cross the sea (boat or zeppelin). </strong> : null}
                {stop.label}: <PreBisMapLink spot={stop.spot} /> <ProvenanceBadge {...PRE_BIS_PROOF.route} />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
