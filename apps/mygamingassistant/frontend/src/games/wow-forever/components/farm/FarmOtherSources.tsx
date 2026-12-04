import CraftSkinningList from "@/games/wow-forever/components/crafting/CraftSkinningList";
import FoodSourceList from "@/games/wow-forever/components/food/detail/FoodSourceList";
import { describeDisenchant } from "@mygamingassistant/api-client/wow/crafting/matSources";
import type { ItemSources } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface FarmOtherSourcesProps {
  sources: ItemSources;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** The ways to get it besides killing for it: disenchant, skin, buy, quest, fish, gather. */
export default function FarmOtherSources({ sources, faction, zoneId, level }: FarmOtherSourcesProps) {
  return (
    <div className="space-y-3">
      {sources.disenchant ? <p className="text-sm">{describeDisenchant(sources.disenchant)}</p> : null}
      {sources.skinning ? <CraftSkinningList skinning={sources.skinning} faction={faction} zoneId={zoneId} level={level} /> : null}
      <FoodSourceList sources={sources} faction={faction} zoneId={zoneId} level={level} />
    </div>
  );
}
