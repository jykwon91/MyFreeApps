import FoodSourceList from "@/games/wow-forever/components/food/detail/FoodSourceList";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import CraftMakeItText from "@/games/wow-forever/components/crafting/CraftMakeItText";
import CraftSkinningList from "@/games/wow-forever/components/crafting/CraftSkinningList";
import { describeDisenchant, unknownMat } from "@mygamingassistant/api-client/wow/crafting/matSources";
import { matSourcePlan } from "@mygamingassistant/api-client/wow/crafting/matSourcePlan";
import { MAT_SOURCE_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/matSourceText";

interface CraftMatSourcesProps {
  itemId: number;
  place: CraftPlace;
  professionLabel: string;
}

/** Everything known about where a material comes from: make it, disenchant, skin, buy, quest, farm. */
export default function CraftMatSources({ itemId, place, professionLabel }: CraftMatSourcesProps) {
  const { sources, madeBy, makeOnly, alsoMake, askMaker, known } = matSourcePlan(itemId, place, professionLabel);
  if (makeOnly) {
    return (
      <p className="text-sm">
        <CraftMakeItText itemId={itemId} place={place} lead={MAT_SOURCE_TEXT.youMake} /> {MAT_SOURCE_TEXT.materialsOnList}
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {sources.disenchant ? (
        <p className="text-sm">
          {describeDisenchant(sources.disenchant)} <span className="text-muted-foreground">{MAT_SOURCE_TEXT.disenchantHow}</span>
        </p>
      ) : null}
      {sources.skinning ? (
        <CraftSkinningList skinning={sources.skinning} faction={place.faction} zoneId={place.zoneId} level={place.level} />
      ) : null}
      {alsoMake ? (
        <p className="text-sm text-muted-foreground">
          <CraftMakeItText itemId={itemId} place={place} lead={MAT_SOURCE_TEXT.alsoMake} />
        </p>
      ) : null}
      {askMaker && madeBy ? <p className="text-sm">{MAT_SOURCE_TEXT.askMaker(madeBy)}</p> : null}
      <FoodSourceList sources={sources} faction={place.faction} zoneId={place.zoneId} level={place.level} preferEasySources />
      {known ? null : <p className="text-sm text-muted-foreground">{unknownMat(itemId)}</p>}
    </div>
  );
}
