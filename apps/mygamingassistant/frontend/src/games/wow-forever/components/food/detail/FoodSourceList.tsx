import FoodContainerList from "@/games/wow-forever/components/food/detail/FoodContainerList";
import FoodDropList from "@/games/wow-forever/components/food/detail/FoodDropList";
import FoodQuestRow from "@/games/wow-forever/components/food/detail/FoodQuestRow";
import FoodVendorList from "@/games/wow-forever/components/food/detail/FoodVendorList";
import { fishingWatersText, questsFor, shownDrop } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { ItemSources } from "@mygamingassistant/api-client/wow/types/recipeSources";

interface FoodSourceListProps {
  sources: ItemSources;
  faction: PlayerFaction;
  zoneId: number | null;
  /** The player's level, to rank the mobs they can farm first. Null = not set. */
  level: number | null;
  /**
   * A reagent you can buy, fish or open from a clam doesn't need a list of mobs that happen to drop it —
   * unless half the world drops it (cloth), which is the main way to get it.
   */
  preferEasySources?: boolean;
}

/** Every known source, in the order a player would try them: buy, quest, fish, open, farm. */
export default function FoodSourceList({ sources, faction, zoneId, level, preferEasySources = false }: FoodSourceListProps) {
  const quests = questsFor(sources.quests, faction);
  const drop = shownDrop(sources, faction, zoneId, preferEasySources);
  return (
    <div className="space-y-3">
      {sources.vendors.length ? <FoodVendorList vendors={sources.vendors} faction={faction} zoneId={zoneId} /> : null}
      {quests.length ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Quest reward</p>
          <ul className="space-y-2">
            {quests.map((q) => (
              <FoodQuestRow key={q.id} quest={q} faction={faction} />
            ))}
          </ul>
        </div>
      ) : null}
      {sources.fishing.length ? (
        <p className="text-sm">
          <span className="font-medium">Fish for it in</span> {fishingWatersText(sources.fishing)}.
        </p>
      ) : null}
      {sources.containers.length ? <FoodContainerList sources={sources} faction={faction} zoneId={zoneId} level={level} /> : null}
      {drop ? <FoodDropList drop={drop} faction={faction} zoneId={zoneId} level={level} /> : null}
    </div>
  );
}
