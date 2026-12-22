import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import { relatedMaps } from "@mygamingassistant/api-client/wow/worldMap/where";
import { whereSentence } from "@mygamingassistant/api-client/wow/worldMap/whereSentence";

interface WhereSummaryProps {
  data: WorldMapData;
  places: readonly Place[];
  zoneId: number | null;
  position: { x: number; y: number } | null;
  /** The spot is a town's centre, not coordinates read off the game. */
  approximate: boolean;
  /** Bare coordinates were put on the zone already picked — offer the city / zone sharing its ground. */
  onCurrentZone: boolean;
  onMoveMap: (mapId: number) => void;
}

/** Where the page thinks you are, in words — always visible, announced when it changes. */
export default function WhereSummary(props: WhereSummaryProps) {
  const { data, places, zoneId, position, onCurrentZone, onMoveMap } = props;
  const zone = zoneId === null ? undefined : data.zoneById.get(zoneId);
  const alternatives = onCurrentZone && zone && position ? relatedMaps(zone, data) : [];
  return (
    <div className="space-y-1">
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {whereSentence(data, places, zoneId, position, props.approximate)}
      </p>
      {alternatives.map((map) => (
        <button
          key={map.id}
          type="button"
          onClick={() => onMoveMap(map.id)}
          className="text-sm underline underline-offset-2 min-h-[44px] sm:min-h-0 text-left"
        >
          Read those inside {map.name}? Use the {map.name} map
        </button>
      ))}
    </div>
  );
}
