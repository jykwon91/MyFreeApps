import FoodSourceList from "@/games/wow-forever/components/food/detail/FoodSourceList";
import type { CraftPlace } from "@/games/wow-forever/components/crafting/CraftLearnLine";
import CraftMakeItText from "@/games/wow-forever/components/crafting/CraftMakeItText";
import CraftSkinningList from "@/games/wow-forever/components/crafting/CraftSkinningList";
import { describeDisenchant, isGathered, soldToYou, unknownMat } from "@mygamingassistant/api-client/wow/crafting/matSources";
import { hasSources } from "@mygamingassistant/api-client/wow/food/recipeSources";

/** Disenchant isn't a recipe or in the spellbook — Forever keeps it in the Professions window (K). */
const DISENCHANT_HOW =
  "Disenchant isn't in the Enchanting window or your spellbook: press K, drag Disenchant from the main tab to a bar, cast it, then click the green item in your bags.";

interface CraftMatSourcesProps {
  itemId: number;
  place: CraftPlace;
  professionLabel: string;
}

/** Everything known about where a material comes from: make it, disenchant, skin, buy, quest, farm. */
export default function CraftMatSources({ itemId, place, professionLabel }: CraftMatSourcesProps) {
  const madeBy = place.file.madeBy[String(itemId)] ?? null;
  const sources = place.sources.reagent(itemId);
  const own = madeBy === professionLabel;
  if (own && !isGathered(sources)) {
    return <p className="text-sm">
        <CraftMakeItText itemId={itemId} place={place} lead="You make this yourself" /> Its materials are on the shopping list.
      </p>;
  }

  const known = hasSources(sources) || madeBy !== null;
  // A vendor sells it (Copper Rod) — no need to send you to a Blacksmith.
  const askMaker = madeBy !== null && !own && !soldToYou(sources, place.faction);
  return (
    <div className="space-y-3">
      {sources.disenchant ? (
        <p className="text-sm">
          {describeDisenchant(sources.disenchant)}{" "}
          <span className="text-muted-foreground">{DISENCHANT_HOW}</span>
        </p>
      ) : null}
      {sources.skinning ? (
        <CraftSkinningList skinning={sources.skinning} faction={place.faction} zoneId={place.zoneId} level={place.level} />
      ) : null}
      {own ? <p className="text-sm text-muted-foreground">
          <CraftMakeItText itemId={itemId} place={place} lead="You can also make it yourself" />
        </p> : null}
      {askMaker ? (
        <p className="text-sm">
          Made by {madeBy} — buy it at the auction house, or ask a player with {madeBy} to make it.
        </p>
      ) : null}
      <FoodSourceList sources={sources} faction={place.faction} zoneId={place.zoneId} level={place.level} preferEasySources />
      {known ? null : (
        <p className="text-sm text-muted-foreground">{unknownMat(itemId)}</p>
      )}
    </div>
  );
}
