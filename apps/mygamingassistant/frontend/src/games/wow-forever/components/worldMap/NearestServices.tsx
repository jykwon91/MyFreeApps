import PoiRow from "@/games/wow-forever/components/worldMap/PoiRow";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import type { PlayerFaction, WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { HeroRow } from "@mygamingassistant/api-client/wow/worldMap/worldMapModel";

interface NearestServicesProps {
  rows: readonly HeroRow[];
  data: WorldMapData;
  faction: PlayerFaction;
  selectedPoiId: string | null;
  onToggle: (poiId: string) => void;
  onDirections: (poiId: string) => void;
}

/** The hero list: the closest of each everyday service, your class trainer first. */
export default function NearestServices(props: NearestServicesProps) {
  const { rows, data, faction, selectedPoiId, onToggle, onDirections } = props;
  return (
    <section aria-labelledby="wm-nearest" className="space-y-3">
      <h2 id="wm-nearest" className="text-lg font-semibold">
        {WORLD_MAP_COPY.nearestHeading}
      </h2>
      <div className="space-y-3">
        {rows.map(({ filter, best }) => {
          if (!best) {
            return (
              <p key={filter.id} className="rounded-lg border p-3 text-sm text-muted-foreground">
                {WORLD_MAP_COPY.noneNearest(filter.label)}
              </p>
            );
          }
          return (
            <PoiRow
              key={filter.id}
              heading={filter.label}
              ranked={best}
              data={data}
              faction={faction}
              selected={best.poi.id === selectedPoiId}
              onToggle={onToggle}
              onDirections={onDirections}
            />
          );
        })}
      </div>
    </section>
  );
}
