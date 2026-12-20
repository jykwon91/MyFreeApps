import FoodDirectionsLink from "@/games/wow-forever/components/food/detail/FoodDirectionsLink";
import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { herbSpotLabel } from "@mygamingassistant/api-client/wow/gold/herbSpotLabel";
import type { HerbOtherZone } from "@mygamingassistant/api-client/wow/types/gold/herbOtherZone";

interface GoldHerbOtherSpotsProps {
  herb: string;
  others: readonly HerbOtherZone[];
}

/** The herb's next best spots, each with its own Directions. */
export default function GoldHerbOtherSpots({ herb, others }: GoldHerbOtherSpotsProps) {
  if (others.length === 0) return null;
  return (
    <div className="space-y-0.5">
      <p className="text-xs text-muted-foreground">{GOLD_COPY.herbs.alsoGrows}</p>
      <ul className="list-none space-y-0.5" role="list" aria-label={GOLD_COPY.herbs.otherPlaces(herb)}>
        {others.map((o) => (
          <li key={o.spot.zoneId} className="flex flex-wrap items-center gap-x-3 text-sm" data-testid="herb-other-spot">
            <span>{herbSpotLabel(o.spot)}</span>
            <FoodDirectionsLink spot={o.spot} name={`${herb} in ${o.spot.zoneName}`} />
          </li>
        ))}
      </ul>
    </div>
  );
}
