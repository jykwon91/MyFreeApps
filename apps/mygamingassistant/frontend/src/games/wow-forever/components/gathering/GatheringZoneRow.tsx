import FoodDirectionsLink from "@/games/wow-forever/components/food/detail/FoodDirectionsLink";
import GatheringLockedNote from "@/games/wow-forever/components/gathering/GatheringLockedNote";
import ItemNameList from "@/games/wow-forever/components/shared/ItemNameList";
import { placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { zoneLevelNote } from "@mygamingassistant/api-client/wow/gathering/zoneLevelNote";
import type { GatheringZone } from "@mygamingassistant/api-client/wow/types/gathering/gatheringZone";

/** One zone to gather in: what's worth it there, its levels, and Directions to the busiest spot. */
export default function GatheringZoneRow({ zone }: { zone: GatheringZone }) {
  const note = zoneLevelNote(zone);
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 p-3" data-zone={zone.zoneId}>
      <div className="min-w-0 space-y-0.5">
        <p className="font-semibold">{zone.zoneName}</p>
        <p className="text-sm text-muted-foreground">
          <ItemNameList items={zone.nodes} suffix={(node) => <GatheringLockedNote node={node} />} /> · {zone.count} spawn points at
          skill {zone.skill}, most near {placeLabel(zone.spot)}
        </p>
        {zone.pickableCount < zone.totalCount && (
          <p className="text-xs text-muted-foreground" data-testid="zone-harder">
            {zone.totalCount - zone.pickableCount} of {zone.totalCount} spawns here need more skill than {zone.skill}.
          </p>
        )}
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      <FoodDirectionsLink spot={zone.spot} name={zone.zoneName} />
    </li>
  );
}
