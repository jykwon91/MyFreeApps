import FoodDropList from "@/games/wow-forever/components/food/detail/FoodDropList";
import FoodObjectSpotRow from "@/games/wow-forever/components/food/detail/FoodObjectSpotRow";
import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { describeGather, gatherOfSpots, hostileGroundLabel, rankObjectSpots } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { ItemSources } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface FoodContainerListProps {
  sources: Pick<ItemSources, "containers" | "objectSpots" | "containerDrops">;
  faction: PlayerFaction;
  zoneId: number | null;
  /** The player's level, to rank the mobs they can farm first. Null = not set. */
  level: number | null;
}

/**
 * Clams, herbs and crates that hold it — and where: the zones with the most
 * of them on the ground (yours first), or the mobs that drop the clam. A
 * chest with no fixed spot is only named.
 */
export default function FoodContainerList({ sources, faction, zoneId, level }: FoodContainerListProps) {
  const { containers, objectSpots, containerDrops } = sources;
  const severalKinds = containers.length > 1;
  const gather = gatherOfSpots(objectSpots);
  return (
    <div className="space-y-2">
      <p className="text-sm">
        <span className="font-medium">{gather ? ITEM_SOURCES_COPY.gatherFrom(describeGather(gather)) : ITEM_SOURCES_COPY.foundIn}</span> {containers.join(", ")}.
      </p>
      {objectSpots.length ? (
        <ul className="space-y-2" aria-label={ITEM_SOURCES_COPY.whereToFindThem}>
          {rankObjectSpots(objectSpots, faction, zoneId).map((o) => (
            <FoodObjectSpotRow key={`${o.name}-${o.spot.zoneId}`} object={o} named={severalKinds} warning={hostileGroundLabel(o.spot, faction)} />
          ))}
        </ul>
      ) : null}
      {containerDrops.map(({ name, drop }) => (
        <div key={name} className="space-y-2">
          <p className="text-sm">
            <span className="font-medium">{name}</span>{" "}
            <span className="text-muted-foreground">{ITEM_SOURCES_COPY.openFromBags}</span>
          </p>
          <FoodDropList drop={drop} faction={faction} zoneId={zoneId} level={level} />
        </div>
      ))}
    </div>
  );
}
