import ItemNameList from "@/games/wow-forever/components/shared/ItemNameList";
import FoodDirectionsLink from "@/games/wow-forever/components/food/detail/FoodDirectionsLink";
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
          <ItemNameList items={zone.nodes} /> · {zone.count} spawn points, most near {placeLabel(zone.spot)}
        </p>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      <FoodDirectionsLink spot={zone.spot} name={zone.zoneName} />
    </li>
  );
}
