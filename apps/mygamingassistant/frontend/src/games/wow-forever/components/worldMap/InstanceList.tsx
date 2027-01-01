import { useState } from "react";
import clsx from "clsx";
import InstanceInterior from "@/games/wow-forever/components/worldMap/InstanceInterior";
import InstanceLevel from "@/games/wow-forever/components/worldMap/InstanceLevel";
import PoiRow from "@/games/wow-forever/components/worldMap/PoiRow";
import { useInteriors } from "@mygamingassistant/api-client/wow/hooks/useInteriors";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import {
  INSTANCE_KIND,
  type PlayerFaction,
  type WorldMapData,
} from "@mygamingassistant/api-client/wow/types/worldMap";
import { instanceBand, LEVEL_BAND } from "@mygamingassistant/api-client/wow/worldMap/levels";
import type { Interior } from "@mygamingassistant/api-client/wow/worldMap/interiors";
import type { RankedPoi } from "@mygamingassistant/api-client/wow/worldMap/nearest";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { MAP_PAGE_SIZES } from "@mygamingassistant/api-client/wow/data/worldMap/mapListPageSizes";

const ENTRANCE_ID = /^classic-i-(\d+)$/;

/** A Classic entrance row's interior and its area trigger, when we have one walked. */
function interiorOf(
  poi: RankedPoi["poi"],
  interiors: ReadonlyMap<number, Interior> | null,
) {
  const trigger = ENTRANCE_ID.exec(poi.id)?.[1];
  const interior = interiors?.get(Number(poi.tag));
  if (!trigger || !interior || !interior.entrances.has(Number(trigger)))
    return null;
  return { interior, trigger: Number(trigger) };
}

interface InstanceListProps {
  data: WorldMapData;
  faction: PlayerFaction;
  level: number | null;
  instances: readonly RankedPoi[];
  selectedPoiId: string | null;
  onToggle: (poiId: string) => void;
  onDirections: (poiId: string) => void;
}

/** Dungeon and raid entrances, nearest first; ones too low for you are dimmed. */
export default function InstanceList(props: InstanceListProps) {
  const {
    data,
    faction,
    level,
    instances,
    selectedPoiId,
    onToggle,
    onDirections,
  } = props;
  const [limit, setLimit] = useState(MAP_PAGE_SIZES.instances);
  const interiors = useInteriors();
  const shown = instances.slice(0, limit);

  return (
    <section aria-labelledby="wm-instances" className="space-y-3">
      <h2 id="wm-instances" className="text-lg font-semibold">
        {WORLD_MAP_COPY.instancesHeading}
      </h2>
      <p className="text-sm text-muted-foreground">
        Levels: <ProvenanceBadge provenance={PROVENANCE.client} /> Entrances:{" "}
        <ProvenanceBadge provenance={PROVENANCE.classic} /> Forever&apos;s new dungeons aren&apos;t mapped yet.
      </p>
      <div className="space-y-3">
        {shown.map((ranked) => {
          const inside = interiorOf(ranked.poi, interiors);
          return (
            <div
              key={ranked.poi.id}
              className={clsx(
                level !== null &&
                  instanceBand(ranked.poi, level) === LEVEL_BAND.grey &&
                  "opacity-60",
              )}
            >
              <PoiRow
                ranked={ranked}
                data={data}
                faction={faction}
                heading={
                  ranked.poi.subkind === INSTANCE_KIND.raid ? "Raid" : "Dungeon"
                }
                selected={ranked.poi.id === selectedPoiId}
                onToggle={onToggle}
                onDirections={onDirections}
                footer={
                  inside && (
                    <InstanceInterior
                      interior={inside.interior}
                      trigger={inside.trigger}
                      name={ranked.poi.name}
                      rowId={`wm-row-${ranked.poi.id}`}
                    />
                  )
                }
              >
                <InstanceLevel poi={ranked.poi} level={level} />
              </PoiRow>
            </div>
          );
        })}
      </div>
      {instances.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((n) => n + MAP_PAGE_SIZES.instances)}
          className="rounded-md border px-4 text-sm min-h-[44px] hover:bg-muted/40"
        >
          Show more dungeons
        </button>
      )}
    </section>
  );
}
